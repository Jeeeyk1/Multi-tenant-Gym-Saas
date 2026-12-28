# First-Time Server Setup — Hetzner CPX31 (manual, without Docker)

> **Superseded for test and production.** Environments are now deployed with Docker:
> `docker-compose.prod.yml`, images from `.github/workflows/deploy.yml`, and the runbook in
> `docs/deployment/test-environment.md` (Cloudflare Tunnel, no open ports, env files in `/etc/gym-saas/`).
> This guide is kept as the **alternative** for a manual install on a box without Docker. Its environment table is
> not the full list; `deploy/api.env.example` and `.env.example` are.

This guide covers a **from-zero, single-box deployment** of the full stack: Postgres, Redis,
the NestJS API (PM2 cluster), and the Next.js web dashboard on one CPX31 (4 vCPU / 8 GB).

The mobile app is distributed via EAS Build / App Store — it is **not** deployed to this server.
See `docs/deployment/mobile-release.md` when that time comes.

> **Security target:** `docs/deployment/infrastructure-security.md` describes how production should be
> protected. It uses Cloudflare Tunnel (no open ports), SSH over Tailscale, Cloudflare Access in front of the admin app, and least-privilege
> Postgres roles. Where this guide differs (Nginx + Certbot, ports 80/443 open), follow that document.

---

## 1. Server provisioning

1. Create a **Hetzner CPX31** (or equivalent) — Ubuntu 24.04 LTS.
2. Add your SSH key during provisioning.
3. SSH in as root, then create a non-root deploy user:

```bash
adduser deploy
usermod -aG sudo deploy
# copy your SSH key to the new user
rsync --archive --chown=deploy:deploy ~/.ssh /home/deploy
```

Log out and back in as `deploy` for all remaining steps.

---

## 2. System dependencies

```bash
sudo apt update && sudo apt upgrade -y

# Runtime dependencies
sudo apt install -y git curl build-essential

# Node 22 via nvm (matches your engines constraint)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
source ~/.bashrc
nvm install 22
nvm use 22
nvm alias default 22

# pnpm
npm install -g pnpm

# PM2 (process manager — see ecosystem.config.js)
npm install -g pm2

# Postgres client tools (for running migrations manually)
sudo apt install -y postgresql-client
```

---

## 3. PostgreSQL

Install Postgres 16 on the same box:

```bash
sudo apt install -y postgresql-16

# Start and enable
sudo systemctl enable postgresql
sudo systemctl start postgresql

# Create the database (as the postgres superuser)
sudo -u postgres createdb gymsaas
```

Then the least-privilege roles (`infrastructure-security.md` §4): `gym_migrator` owns the schema and runs
migrations, `gym_app` is the API (no DDL, `statement_timeout` 30s), `gym_backup` is read-only. From the repository
(section 5), once, and again after any password change (it is idempotent):

```bash
cd /home/deploy/gym-saas
for r in MIGRATOR APP BACKUP; do echo "GYM_${r}_PASSWORD=$(openssl rand -hex 32)"; done   # keep these
sudo -u postgres psql -c '\password postgres'     # superuser password, for this step only
DATABASE_ADMIN_URL=postgresql://postgres:SUPERUSER_PASSWORD@localhost:5432/gymsaas \
  GYM_MIGRATOR_PASSWORD=... GYM_APP_PASSWORD=... GYM_BACKUP_PASSWORD=... \
  pnpm db:bootstrap-roles
```

`DATABASE_URL` in `.env` uses `gym_app`; migrations and seeds (section 7) run with
`DATABASE_URL=postgresql://gym_migrator:...@localhost:5432/gymsaas` in front of the command.

**Postgres tuning for 8 GB** (edit `/etc/postgresql/16/main/postgresql.conf`):

```conf
shared_buffers        = 2GB          # ~25% of RAM
effective_cache_size  = 6GB          # ~75% of RAM
work_mem              = 16MB         # per sort/hash operation
maintenance_work_mem  = 256MB        # VACUUM, CREATE INDEX
max_connections       = 100          # sized for 2 workers × 10 pool + headroom
wal_buffers           = 16MB
checkpoint_completion_target = 0.9
random_page_cost      = 1.1          # SSD
```

```bash
sudo systemctl restart postgresql
```

---

## 4. Redis

```bash
sudo apt install -y redis-server

# Set a password — edit /etc/redis/redis.conf
sudo sed -i 's/# requirepass foobared/requirepass CHANGE_ME_REDIS_PASSWORD/' /etc/redis/redis.conf

# Bind to localhost only (it's a single-box deploy)
sudo sed -i 's/^bind .*/bind 127.0.0.1/' /etc/redis/redis.conf

sudo systemctl enable redis-server
sudo systemctl restart redis-server

# Verify
redis-cli -a CHANGE_ME_REDIS_PASSWORD ping   # → PONG
```

---

## 5. Clone the repository

```bash
cd /home/deploy
git clone <YOUR_REPO_URL> gym-saas
cd gym-saas
pnpm install
```

---

## 6. Environment variables

Copy the example and fill in every value:

```bash
cp .env.example .env
nano .env       # or your preferred editor
```

### Required values (production)

| Variable | Notes |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | `9001` (API port; Nginx proxies to this) |
| `API_PREFIX` | `api/v1` |
| `PLATFORM_TIMEZONE` | Optional, default `Asia/Manila`. The platform's business zone (an IANA name): admin console revenue this month follows its calendar. Gym figures use each gym's own timezone. An invalid name stops the API at startup |
| `TRUST_CF_CONNECTING_IP` | `true` behind Cloudflare Tunnel, so rate limits see the visitor's IP rather than the tunnel's. Leave `false` on any host that also accepts traffic directly |
| `INTERNAL_PROXY_SECRET` | Optional, same value for the API, web and admin servers. Web and admin send it with the visitor's IP on server-side API calls, so sign-in rate limits count each visitor. Generate: `openssl rand -base64 48` (at least 32 characters) |
| `DATABASE_URL` | `postgresql://gym_app:PASSWORD@localhost:5432/gymsaas?connection_limit=10&pool_timeout=15&connect_timeout=10` |
| `REDIS_URL` | `redis://:REDIS_PASSWORD@localhost:6379` |
| `JWT_SECRET` | Gym and organization tokens. Generate: `openssl rand -base64 48` (at least 32 characters) |
| `JWT_ACCESS_EXPIRES_IN` | `15m` |
| `JWT_REFRESH_EXPIRES_IN` | `7d` |
| `JWT_ADMIN_SECRET` | Admin console tokens. Generate: `openssl rand -base64 48`; must differ from `JWT_SECRET` |
| `JWT_ADMIN_EXPIRES_IN` | `1h` (default) |
| `MFA_ENCRYPTION_KEY` | Encrypts admin authenticator secrets. Generate: `openssl rand -base64 32` (exactly 32 bytes). Back it up with the database backups: if it is lost, every admin has to set up their authenticator again |
| `MFA_ISSUER` | Optional. The name the authenticator app shows (default `VerSolutions`) |
| `CORS_ORIGINS` | Required in production. The web, admin and landing origins, comma-separated, e.g. `https://your-domain.com,https://admin.your-domain.com,https://your-landing-domain.com`. The API doesn't start without it |
| `WEB_URL` | Required in production: `https://your-domain.com` (links in emails) |
| `LANDING_URL` | Required in production: `https://your-landing-domain.com` |
| `EMAIL_FROM` | `noreply@your-domain.com` |
| `RESEND_API_KEY` | From resend.com dashboard |
| `CLOUDINARY_CLOUD_NAME` | From Cloudinary dashboard |
| `CLOUDINARY_API_KEY` | From Cloudinary dashboard |
| `CLOUDINARY_API_SECRET` | From Cloudinary dashboard |
| `ANTHROPIC_API_KEY` | From console.anthropic.com (AI assistant feature) |
| `ANTHROPIC_INSIGHTS_MODEL` | `claude-haiku-4-5` |
| `AI_PROVIDER` | `groq` (member-facing AI features) |
| `AI_API_KEY` | From groq.com or anthropic.com |
| `AI_TIMEOUT_MS` | Optional, default `60000`. Longest any AI call may take; AI clients never retry on their own |
| `AI_BASE_URL`, `ANTHROPIC_BASE_URL` | Optional. Provider API base URLs; default to the providers' public APIs |
| `SIGNUP_REQUEST_DAILY_CAP` | Optional, default `200`. Landing sign-up requests accepted per UTC day across all visitors |
| `NEXT_PUBLIC_API_URL` | `https://your-domain.com/api/v1` |

**Generate all secrets in one pass:**
```bash
echo "JWT_SECRET=$(openssl rand -base64 48)"
echo "JWT_ADMIN_SECRET=$(openssl rand -base64 48)"
echo "MFA_ENCRYPTION_KEY=$(openssl rand -base64 32)"
```

Changing `JWT_SECRET`, `JWT_ADMIN_SECRET` or `JWT_ISSUER` signs everyone out: tokens signed with the old values no
longer verify, and people sign in again.

### Web app environment (.env in apps/web or as build-time vars)

```bash
NEXT_PUBLIC_API_URL=https://your-domain.com/api/v1
NEXT_PUBLIC_LANDING_URL=https://your-landing-domain.com
```

`NEXT_PUBLIC_API_URL` (and `NEXT_PUBLIC_SENTRY_DSN`, when set) also feed the Content-Security-Policy's
`connect-src`. At runtime, `CSP_REPORT_ONLY=true` sends the policy as report-only (nothing blocked); leave it unset
or `false` in production.

---

## 7. Database setup

```bash
cd /home/deploy/gym-saas

# Generate the Prisma client
pnpm prisma:generate

# Migrations and seeds run as the schema owner, not as the API's gym_app
export MIGRATOR_URL=postgresql://gym_migrator:PASSWORD@localhost:5432/gymsaas

# Run all SQL migrations
DATABASE_URL=$MIGRATOR_URL pnpm db:migrate

# Seed roles, permissions and plans. With NODE_ENV=production in .env the dev
# fixtures (005_dev_fixtures.sql — demo gym and test logins) are skipped.
DATABASE_URL=$MIGRATOR_URL pnpm db:seed

# Seed the first superadmin (prompts for email/password)
DATABASE_URL=$MIGRATOR_URL pnpm seed:admin
```

The admin's first sign-in at the admin console asks them to set up an authenticator app (scan a QR code, enter
a code) and shows 10 backup codes once. Every later sign-in asks for a code after the password.

Verify the DB is clean:
```bash
psql "postgresql://gym_app:PASSWORD@localhost:5432/gymsaas" \
  -c "SELECT tier, count(*) FROM plans GROUP BY tier ORDER BY tier;"
# Should show: BASIC / ENTERPRISE / GROWTH — 1 row each
```

---

## 8. Build the applications

```bash
cd /home/deploy/gym-saas

# API
pnpm --filter @gym-saas/api build

# Web
pnpm --filter @gym-saas/web build
```

---

## 9. Start the API with PM2

```bash
cd /home/deploy/gym-saas/apps/api

# Start 2-worker cluster (see ecosystem.config.js for sizing rationale)
pm2 start ecosystem.config.js

# Save so it survives reboots
pm2 save

# Register PM2 to start on boot
pm2 startup
# → Run the printed sudo command

# Verify both workers are running
pm2 list
pm2 logs gym-api --lines 20
```

---

## 10. Start the web app

```bash
cd /home/deploy/gym-saas

# Start Next.js (port 9002 or whichever you choose)
pm2 start "pnpm --filter @gym-saas/web start -- --port 9002" --name gym-web
pm2 save
```

---

## 11. Nginx reverse proxy + TLS

Install Nginx and Certbot:

```bash
sudo apt install -y nginx certbot python3-certbot-nginx
```

Create `/etc/nginx/sites-available/gym-saas`:

```nginx
server {
    server_name your-domain.com www.your-domain.com;

    # Web dashboard
    location / {
        proxy_pass         http://localhost:9002;
        proxy_http_version 1.1;
        proxy_set_header   Upgrade $http_upgrade;
        proxy_set_header   Connection 'upgrade';
        proxy_set_header   Host $host;
        proxy_cache_bypass $http_upgrade;
    }

    # API + WebSocket (Socket.IO)
    location /api/ {
        proxy_pass         http://localhost:9001;
        proxy_http_version 1.1;
        proxy_set_header   Upgrade $http_upgrade;
        proxy_set_header   Connection 'upgrade';
        proxy_set_header   Host $host;
        proxy_set_header   X-Real-IP $remote_addr;
        # Overwrite, don't append: a client-supplied X-Forwarded-For must never reach the API.
        proxy_set_header   X-Forwarded-For $remote_addr;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        # Allow large file uploads (exercise photos, meal photos)
        client_max_body_size 15M;
    }

    # Socket.IO chat — WebSocket upgrade path
    location /chat {
        proxy_pass         http://localhost:9001;
        proxy_http_version 1.1;
        proxy_set_header   Upgrade $http_upgrade;
        proxy_set_header   Connection 'upgrade';
        proxy_set_header   Host $host;
        proxy_read_timeout 3600s;
    }
}
```

Enable and get a TLS certificate:

```bash
sudo ln -s /etc/nginx/sites-available/gym-saas /etc/nginx/sites-enabled/
sudo nginx -t          # verify config
sudo systemctl reload nginx

# Issue TLS cert (replace with your domain)
sudo certbot --nginx -d your-domain.com -d www.your-domain.com
```

Certbot auto-renews via a cron job. Verify: `sudo certbot renew --dry-run`.

---

## 12. Firewall

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
sudo ufw status
```

Only ports 22, 80, and 443 should be open. Postgres (5432) and Redis (6379) stay localhost-only.

---

## 13. Smoke tests

After setup, verify each layer:

```bash
# API health check
curl https://your-domain.com/api/v1/health

# DB connection (from API logs)
pm2 logs gym-api --lines 5   # should show "Database connection established"

# Redis
redis-cli -a REDIS_PASSWORD ping   # → PONG

# Web dashboard
curl -I https://your-domain.com   # should return 200
```

Then test the full flow manually:
1. Go to `https://your-domain.com` → enter a gym code → login as the gym owner
2. Verify the dashboard loads and shows active check-ins
3. Run the AI assistant — test one question (needs `ANTHROPIC_API_KEY` set)

---

## 14. Set Anthropic spend cap (do this before going live)

In [console.anthropic.com](https://console.anthropic.com) → **Settings → Limits**, set a monthly
hard spend cap (recommended: $20–$50 to start). This is the only protection against a billing
surprise from a bug or a stolen key. The application-layer quota (`aiTokensUsed`) is a second line
of defence, not a replacement.

---

## 15. Ongoing operations

### Deploy a new version

```bash
cd /home/deploy/gym-saas
git pull

pnpm install

# Run any new migrations first (as gym_migrator)
DATABASE_URL=$MIGRATOR_URL pnpm db:migrate

# Rebuild
pnpm --filter @gym-saas/api build
pnpm --filter @gym-saas/web build

# Zero-downtime reload (PM2 clusters one worker at a time)
pm2 reload gym-api
pm2 restart gym-web
```

### Admin lost their authenticator and backup codes

After confirming the request really comes from that admin (call them, don't trust the email alone):

```bash
cd /home/deploy/gym-saas
pnpm db:reset-admin-mfa admin@example.com
```

Their password still works; their next sign-in asks them to set up an authenticator again. The old backup codes
stop working.

### View logs

```bash
pm2 logs gym-api          # API (both workers)
pm2 logs gym-web          # web
sudo journalctl -u nginx  # Nginx
sudo journalctl -u postgresql  # Postgres
```

### Monitor

```bash
pm2 monit               # live CPU/memory per worker
pm2 list                # summary
```

### Backup Postgres

Use the same encrypted off-box backup as the Docker setup (`test-environment.md` §14), with the scripts in
`deploy/backup/` run from cron instead of the compose service. Install `age` and `rclone`
(`sudo apt install -y age rclone`), put the `PG*` and `BACKUP_*` variables in a root-only file
(`/etc/gym-saas/backup.env`, mode 0600, `PGUSER=gym_backup`), then:

```bash
# Daily at 03:00 (server in Asia/Manila)
sudo crontab -e
# 0 3 * * * set -a; . /etc/gym-saas/backup.env; /home/deploy/gym-saas/deploy/backup/backup.sh >> /var/log/gym-backup.log 2>&1
```

A local `pg_dump` on the same disk is not a backup. Run the monthly restore drill from `test-environment.md` §14.

---

## Checklist — first-time setup

- [ ] Server created, SSH key set, non-root user `deploy` created
- [ ] Node 22, pnpm, PM2 installed
- [ ] Postgres 16 installed, tuned, database created, `pnpm db:bootstrap-roles` run
- [ ] Redis installed, password set, localhost-only
- [ ] Repo cloned, `pnpm install` done
- [ ] `.env` filled in — all secrets generated with `openssl rand`
- [ ] `pnpm prisma:generate` run
- [ ] `pnpm db:migrate` run — no errors
- [ ] `pnpm db:seed` run — plans show 1 row per tier
- [ ] `pnpm seed:admin` run — first superadmin created
- [ ] API built + started with PM2 (`pm2 list` shows 2 workers online)
- [ ] Web built + started with PM2
- [ ] Nginx config in place, `nginx -t` clean
- [ ] TLS cert issued via Certbot
- [ ] UFW enabled — only 22, 80, 443 open
- [ ] Health check returns 200: `curl https://your-domain.com/api/v1/health`
- [ ] Anthropic spend cap set in console
- [ ] PM2 startup registered (`pm2 startup` + `pm2 save`)
- [ ] Encrypted backup cron added, first backup restored once
