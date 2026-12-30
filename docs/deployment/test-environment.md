# Test Environment Runbook

How to stand up and run the test environment: one ARM VM (Oracle Cloud Always Free, Ampere A1) running the whole
stack in Docker behind a Cloudflare Tunnel. Production uses the same files and steps on its own server (a Singapore
VPS, likely x86) with its own domain, secrets and GitHub Environment; the images are multi-arch, so nothing changes
between the two.

What each layer must look like (and why) is in `infrastructure-security.md`. This document is the how.
The older manual install (PM2, Nginx, Certbot) is in `first-time-setup.md` and is now the alternative path.

Placeholders: `<test-domain>` is the test domain (separate from the production `<domain>`; both still to be
chosen), `<tailnet-host>` is the server's Tailscale name.

---

## 1. What runs where

```
Cloudflare (DNS, TLS, WAF, Access)
   │  Tunnel (outbound from the server; no inbound ports)
   ▼
cloudflared ──► web:9002     app.<test-domain>, *.<test-domain> (gym subdomains)
            ──► admin:9003   admin.<test-domain>
            ──► api:9001     api.<test-domain>  (2 replicas)
                   │
           ┌───────┴────────┐   internal network, no internet, no published ports
        postgres:5432   redis:6379
             │
          backup ──► Cloudflare R2 (encrypted dumps; its own network with internet access)
```

| Service | Image | Notes |
|---|---|---|
| `postgres` | `postgres:16-alpine` | Volume `postgres_data`. scram-sha-256 |
| `redis` | `redis:7-alpine` | Volume `redis_data`, AOF on. ACL user `gym_api`; the default user is off |
| `db-roles` | `gym-saas-api` | One-shot, as the Postgres superuser, before `migrate` on every deploy: creates or updates `gym_migrator`, `gym_app`, `gym_backup` and their grants (§13) |
| `migrate` | `gym-saas-api` | One-shot, as `gym_migrator`, before the API on every deploy: migrations, then roles, permissions, plans and the exercise library. Dev fixtures are skipped (`NODE_ENV=production`) |
| `api` | `gym-saas-api` | 2 replicas, one Node process each (replaces the PM2 2-worker cluster) |
| `web` | `gym-saas-web` | Built per environment (its public URLs are in the browser bundle) |
| `admin` | `gym-saas-admin` | Same image for every environment |
| `cloudflared` | `cloudflare/cloudflared` | Tunnel token from `compose.env` |
| `backup` | `gym-saas-backup` | Nightly encrypted `pg_dump` to R2 as `gym_backup` (§14). On with `COMPOSE_PROFILES=backup` |

Files on the server:

| Path | Owner, mode | What |
|---|---|---|
| `/opt/gym-saas/docker-compose.prod.yml` | `deploy` | Copied by every deploy |
| `/opt/gym-saas/remote-deploy.sh` | `deploy` | Copied by every deploy |
| `/opt/gym-saas/current-tag`, `previous-tag` | `deploy` | Written by the deploy script |
| `/etc/gym-saas/compose.env` | `root:deploy 0640` | Template `deploy/compose.env.example` |
| `/etc/gym-saas/api.env` | `root:deploy 0640` | Template `deploy/api.env.example` |

---

## 2. Before you start

- A **test domain** on Cloudflare (free plan), separate from production. Gym pages live on subdomains
  (`{slug}.<domain>`), so the test environment needs its own wildcard. A second level under the production domain
  (`{slug}.test.<domain>`) isn't covered by Cloudflare's free certificate, which covers one level only.
- A Tailscale account (free) for SSH; GitHub admin rights on the repository.
- Per-environment provider keys (`infrastructure-security.md` §6): Groq, Anthropic (test workspace, $10 limit),
  Resend (sending key for the test domain), Cloudinary (test cloud), optionally a Sentry project.

---

## 3. Provision the VM (Oracle Cloud)

1. **Compute → Instances → Create**: shape `VM.Standard.A1.Flex` (Always Free covers 4 OCPU / 24 GB in total;
   2 OCPU / 12 GB is plenty for test), image **Canonical Ubuntu 24.04** (aarch64), boot volume 100 GB.
2. Add your SSH public key. Keep the default VCN; note the public IP for the first login only.
3. After Tailscale works (step 4), remove the **ingress rule for port 22** from the subnet's security list. The
   security list then allows no inbound traffic at all.

## 4. Harden the host

As `ubuntu` over the public IP, once:

```bash
sudo adduser --disabled-password --gecos "" deploy
sudo usermod -aG sudo deploy
sudo install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
sudo cp ~/.ssh/authorized_keys /home/deploy/.ssh/ && sudo chown deploy:deploy /home/deploy/.ssh/authorized_keys
echo 'deploy ALL=(ALL) NOPASSWD:ALL' | sudo tee /etc/sudoers.d/deploy   # or set a password instead

# SSH: keys only, no root
sudo tee /etc/ssh/sshd_config.d/10-hardening.conf <<'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
EOF
sudo systemctl reload ssh

# Security updates with an automatic reboot at 04:00 Manila (20:00 UTC)
sudo apt update && sudo apt -y upgrade
sudo apt -y install unattended-upgrades
sudo dpkg-reconfigure -f noninteractive unattended-upgrades
echo 'Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "20:00";' | sudo tee /etc/apt/apt.conf.d/52reboot

# Tailscale; SSH only over the tailnet from here on
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up --advertise-tags=tag:server --hostname=gym-test
```

Reconnect as `deploy@<tailnet-host>` over Tailscale, then remove the port 22 rule in Oracle (step 3.3). Oracle's
Ubuntu image also ships its own iptables rules; leave them, they only matter for inbound traffic.

`ufw` is optional here (no inbound rules exist). If you enable it, allow SSH on `tailscale0` first:
`sudo ufw allow in on tailscale0 to any port 22 && sudo ufw default deny incoming && sudo ufw enable`.

## 5. Install Docker

```bash
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] \
  https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list
sudo apt update && sudo apt -y install docker-ce docker-ce-cli containerd.io docker-compose-plugin
sudo usermod -aG docker deploy    # log out and in again
docker compose version
```

Membership of the `docker` group is root-equivalent; only `deploy` gets it.

## 6. Create the env files

```bash
sudo install -d -m 0750 -o root -g deploy /etc/gym-saas
sudo install -d -m 0755 -o deploy -g deploy /opt/gym-saas
```

Copy `deploy/compose.env.example` and `deploy/api.env.example` from the repository to `/etc/gym-saas/compose.env`
and `/etc/gym-saas/api.env`, fill them in, then lock them down:

```bash
sudo chown root:deploy /etc/gym-saas/*.env && sudo chmod 0640 /etc/gym-saas/*.env
```

Generate every secret on the server, fresh for this environment (never reuse production values):

```bash
echo "POSTGRES_PASSWORD=$(openssl rand -hex 32)"     # compose.env (hex: safe inside a URL)
echo "GYM_MIGRATOR_PASSWORD=$(openssl rand -hex 32)" # compose.env
echo "GYM_APP_PASSWORD=$(openssl rand -hex 32)"      # compose.env
echo "GYM_BACKUP_PASSWORD=$(openssl rand -hex 32)"   # compose.env
echo "REDIS_PASSWORD=$(openssl rand -hex 32)"        # compose.env
echo "JWT_SECRET=$(openssl rand -base64 48)"         # api.env
echo "JWT_ADMIN_SECRET=$(openssl rand -base64 48)"   # api.env
echo "MFA_ENCRYPTION_KEY=$(openssl rand -base64 32)" # api.env; back it up with the database
```

Notes on `api.env`:
- Don't set `DATABASE_URL`, `REDIS_URL`, `NODE_ENV`, `PORT` or `API_PREFIX`: compose sets them.
- Leave optional variables commented out rather than empty; `VAR=` with nothing after it fails the API's config
  check (the Sentry variables are the exception and may be empty).
- `AI_API_KEY` is needed to boot with `AI_PROVIDER=groq`.
- `CORS_ORIGINS` lists `https://app.<test-domain>`, `https://admin.<test-domain>` and `https://<test-domain>`.
- `CORS_ORIGINS`, `WEB_URL` and `LANDING_URL` are required: with `NODE_ENV=production` the API refuses to start
  without them, instead of falling back to localhost.
- `TRUST_CF_CONNECTING_IP=true` (the API is reachable only through the tunnel).

Notes on `compose.env`:
- `INTERNAL_PROXY_SECRET` is given to the api, web and admin containers. Web and admin send it to the API with
  the visitor's IP on server-side calls (sign-in, refresh), so rate limits count each visitor instead of the
  web server. Without it every web visitor shares one rate-limit bucket. `openssl rand -base64 48`.
- `CSP_REPORT_ONLY=true` on test until a few days of normal use show no Content-Security-Policy violations
  (browser console, or Sentry when a browser DSN is set); then `false`. Production keeps `false` (enforced).
  Read at container start, so changing it needs `docker compose up -d web admin`, not a rebuild.

## 7. Cloudflare

**Tunnel.** Zero Trust → Networks → Tunnels → Create a tunnel → Cloudflared → name `gym-saas-test` → choose
Docker and copy the token after `--token` into `CLOUDFLARE_TUNNEL_TOKEN` in `compose.env`. Add public hostnames
in this order (specific ones before the wildcard):

| Public hostname | Service |
|---|---|
| `api.<test-domain>` | `http://api:9001` |
| `admin.<test-domain>` | `http://admin:9003` |
| `app.<test-domain>` | `http://web:9002` |
| `*.<test-domain>` | `http://web:9002` (gym subdomains) |

Cloudflare creates proxied CNAME records for each. If the wildcard record isn't created, add it by hand:
`*` CNAME `<tunnel-id>.cfargotunnel.com`, proxied. The landing site (`<test-domain>`) is a Cloudflare Pages
project, not part of this stack.

**Zone settings** (`infrastructure-security.md` §1): SSL/TLS Full (strict), minimum TLS 1.2, Always Use HTTPS,
HSTS; managed WAF ruleset on; rate limiting rule `/api/v1/auth/*` 20 requests / 10 s per IP → block 1 minute;
Bot Fight Mode **off** (it breaks the mobile app); WebSockets on (the default; chat needs it).

**Access** (Zero Trust → Access → Applications → Self-hosted): one application covering `app.<test-domain>`,
`*.<test-domain>` and `admin.<test-domain>`, allow policy listing the team's and testers' emails, one-time PIN
login, session 7 days. Do **not** put `api.<test-domain>` behind Access: TestFlight and Play test builds call it.

## 8. GitHub

**Environments** (Settings → Environments):

| | `test` | `production` |
|---|---|---|
| Protection | none | **Required reviewers** (at least one); deployment branches and tags: tag pattern `v*` |
| Secrets | see below | same names, production values |

Environment secrets (the deploy job skips with a notice until the first three are set):

| Secret | Value |
|---|---|
| `DEPLOY_HOST` | `<tailnet-host>` (e.g. `gym-test`) |
| `DEPLOY_USER` | `deploy` |
| `DEPLOY_SSH_KEY` | Private half of a key used only for deploys: `ssh-keygen -t ed25519 -f deploy_test -C gha-deploy-test`; append `deploy_test.pub` to `/home/deploy/.ssh/authorized_keys` |
| `DEPLOY_KNOWN_HOSTS` | Output of `ssh-keyscan <tailnet-host>` run from a machine on the tailnet, checked by hand. Required: without it the deploy job fails (it never trusts a key it sees for the first time) |
| `TS_OAUTH_CLIENT_ID`, `TS_OAUTH_SECRET` | Tailscale OAuth client with the `auth_keys` scope and tag `tag:ci`. The tailnet ACL must let `tag:ci` reach `tag:server` on port 22 |

Optional environment variables: `DEPLOY_PATH` (default `/opt/gym-saas`), `DEPLOY_PORT` (default `22`).

**Repository variables** (Settings → Variables → Actions; public values baked into the web image):

| Variable | Example |
|---|---|
| `TEST_NEXT_PUBLIC_API_URL` | `https://api.<test-domain>/api/v1` |
| `TEST_NEXT_PUBLIC_LANDING_URL` | `https://<test-domain>` |
| `TEST_NEXT_PUBLIC_SENTRY_DSN` | browser DSN of the test web project (optional) |
| `PRODUCTION_NEXT_PUBLIC_API_URL`, `PRODUCTION_NEXT_PUBLIC_LANDING_URL`, `PRODUCTION_NEXT_PUBLIC_SENTRY_DSN` | production values |

Images go to `ghcr.io/jeeeyk1/gym-saas-{api,web,admin}` with the workflow's own token; nothing else is needed.

## 9. First deploy

1. Merge to `develop` (or push to it). **Deploy** (`.github/workflows/deploy.yml`) builds the three images for
   amd64 and arm64, tags them `develop-<sha>` and deploys to `test`.
2. The deploy job copies `docker-compose.prod.yml` and `remote-deploy.sh` to `/opt/gym-saas`, then the script pulls,
   runs `migrate`, starts everything and waits until api, web and admin are healthy.
3. Check: `https://api.<test-domain>/api/v1/health` returns 200; `https://app.<test-domain>` asks for the
   Cloudflare Access login, then shows the app.

By hand on the server (same thing the workflow does; log in to GHCR first if the packages are private:
`echo <token with read:packages> | docker login ghcr.io -u <user> --password-stdin`):

```bash
/opt/gym-saas/remote-deploy.sh develop-1a2b3c4
```

Production: tag a commit on `main` (`git tag v1.0.0 && git push origin v1.0.0`). The workflow builds `v1.0.0`
images with the production URLs and waits for a reviewer to approve the `production` deployment.

## 10. Seed the demo gym (no dev fixtures)

`migrate` already loaded roles, permissions, plans and the exercise library. The dev fixtures (demo logins with
known passwords) are never loaded here. Create the rest through the product, as a real customer would be:

```bash
cd /opt/gym-saas
alias dc='docker compose --env-file /etc/gym-saas/compose.env -f docker-compose.prod.yml'

# First system admin (asks for the password so it stays out of the shell history)
read -rp 'Admin email: ' ADMIN_EMAIL; read -rsp 'Admin password: ' ADMIN_PASSWORD; echo
dc run --rm -T -e ADMIN_EMAIL="$ADMIN_EMAIL" -e ADMIN_PASSWORD="$ADMIN_PASSWORD" migrate node db/seeds/seed-admin.js
unset ADMIN_PASSWORD
```

Then sign in at `https://admin.<test-domain>` (it asks you to set up an authenticator on first sign-in), create
the demo gym from the admin console, and activate the owner from the invite email (Resend must be able to send
from the test domain). Members are invited from the web app or registered by staff, as in production.

## 11. Rollback

Every deploy records the tag it replaced. To go back:

```bash
cat /opt/gym-saas/previous-tag
/opt/gym-saas/remote-deploy.sh "$(cat /opt/gym-saas/previous-tag)"
```

Or in GitHub: Actions → Deploy → Run workflow → environment and the image tag to deploy (no build; production
still needs approval). Any tag in GHCR can be deployed this way.

Migrations only go forward: rolling back the images does not undo them. That is safe when the migrations in
between only add things (new tables, nullable columns, indexes). If a release dropped or renamed a column the old
code uses, roll forward with a fix, or restore from backup.

## 12. Logs and day-to-day operations

```bash
cd /opt/gym-saas    # with the dc alias from section 10
dc ps                                   # state and health of every service
dc logs -f --tail 100 api               # both API replicas
dc logs api | grep 'req:<request-id>'   # everything about one request (id from the error or Sentry)
dc logs migrate                         # what the last deploy migrated
dc logs cloudflared                     # tunnel connection
dc exec postgres psql -U gym gym_saas   # SQL shell (superuser; the API itself connects as gym_app)
dc run --rm -T migrate node db/scripts/reset-admin-mfa.js admin@example.com
dc restart api
```

- Docker keeps each container's log as JSON under `/var/lib/docker/containers/`, rotated at 10 MB × 5 files.
- Errors (5xx) also go to Sentry when `SENTRY_DSN` is set, tagged with the same request id.
- Tunnel health: Cloudflare Zero Trust → Networks → Tunnels.
- Disk: `docker system df`; the deploy script prunes dangling images after each deploy.

Before a risky change, take an extra backup on top of the nightly one: `dc run --rm backup backup.sh` (§14).

## 13. Postgres roles

Three roles do the work; the superuser only sets them up (`infrastructure-security.md` §4):

| Role | Owns / can | Used by |
|---|---|---|
| `gym` (`POSTGRES_USER`) | Superuser | `db-roles` only, and `psql` by hand |
| `gym_migrator` | Owns the database, the `public` schema and every table; DDL | `migrate` (migrations, seeds, `seed-admin`, `reset-admin-mfa`) |
| `gym_app` | `SELECT/INSERT/UPDATE/DELETE` on tables, `USAGE/SELECT` on sequences; no DDL; `statement_timeout = 30s` | The API (`DATABASE_URL`) |
| `gym_backup` | `SELECT` on tables and sequences; read-only sessions | `backup` (`pg_dump`) |

`db-roles` (`db/scripts/bootstrap-roles.ts`, bundled in the API image) runs before `migrate` on every deploy. It is
idempotent: it creates missing roles, sets their passwords from `compose.env`, gives every object in `public` to
`gym_migrator`, re-applies the grants, and sets default privileges, so tables and sequences that future migrations
create as `gym_migrator` are granted to `gym_app` and `gym_backup` automatically. A migration that adds a table
needs no `GRANT`.

- **Rotate a role's password:** change it in `compose.env` and redeploy the current tag
  (`remote-deploy.sh "$(cat /opt/gym-saas/current-tag)"`).
- **Fresh server:** nothing extra. Postgres creates the database as `gym`, `db-roles` creates the roles, then
  `migrate` builds the schema as `gym_migrator`.
- **Existing database (created before the roles, everything owned by `gym`), once:**
  1. Add `GYM_MIGRATOR_PASSWORD`, `GYM_APP_PASSWORD` and `GYM_BACKUP_PASSWORD` to `/etc/gym-saas/compose.env`
     (`openssl rand -hex 32` each). Remove `MIGRATE_DATABASE_URL` from `api.env` if it is there; compose sets the
     migrate URL now.
  2. Take a dump first: `dc exec -T postgres pg_dump -U gym -Fc gym_saas > ~/pre-roles.dump`.
  3. Deploy as usual. `db-roles` moves every table, sequence and function to `gym_migrator` and sets the grants; the
     new API containers connect as `gym_app`. The old containers keep serving until the new ones are healthy.
  4. Check:
     ```bash
     dc exec postgres psql -U gym gym_saas -c "SELECT tableowner, count(*) FROM pg_tables WHERE schemaname = 'public' GROUP BY 1"
     # one row: gym_migrator
     dc exec postgres psql -U gym gym_saas -c "SELECT usename, count(*) FROM pg_stat_activity WHERE datname = 'gym_saas' GROUP BY 1"
     # the API's connections show as gym_app
     ```
- **Manual install without Docker:** see `first-time-setup.md` §3 (`pnpm db:bootstrap-roles`).

## 14. Backups and restore

Every night at `BACKUP_TIME_UTC` (default 19:00 UTC, 03:00 Manila) the `backup` service runs
`deploy/backup/backup.sh`:

1. `pg_dump -Fc` as `gym_backup` (read-only).
2. Encrypts the stream with `age` to `BACKUP_AGE_RECIPIENT`, the **public** key. The private key never touches the
   server, so a compromised server can't read its own backups. The plaintext dump never touches the disk.
3. Uploads `<BACKUP_PREFIX><db>-<YYYYMMDDTHHMMSSZ>.dump.age` to R2 with `rclone` and checks the uploaded size.
4. Pings `BACKUP_HEARTBEAT_URL` on success and `<url>/fail` on failure, so a missing or failed night raises an alert.

The schedule is a loop inside the container: no host cron or systemd unit to set up, and it restarts with the
stack. A failed night is logged and reported and the loop carries on. The image (`deploy/backup/Dockerfile`:
`postgres:16-alpine` plus age and rclone) is built and tagged with the others by the deploy workflow.

### One-time setup

1. **age keypair**, on an admin's machine (never the server): `age-keygen -o gym-saas-<env>-backup.key`. The
   printed public key (`age1…`) goes in `BACKUP_AGE_RECIPIENT`. Keep the key file in the team password manager plus
   an offline copy. **Losing it loses every backup.** One keypair per environment.
2. **R2 bucket** (Cloudflare dashboard → R2): one private bucket per environment, e.g. `gym-saas-test-backups`.
   No public access, no custom domain.
   - **Bucket lock** (bucket → Settings → Bucket lock rules): retain all objects for 30 days. Inside that window
     nobody can delete or overwrite a dump, the upload token included.
   - **Lifecycle** (bucket → Settings → Object lifecycle rules): delete objects 31 days after upload, and abort
     incomplete multipart uploads after 1 day. A lock rule wins over a lifecycle rule, so deletion only happens
     after the lock has expired.
3. **Upload token** (R2 → Manage API tokens → Create API token): permission **Object Read & Write**, applied to
   **this bucket only**. R2 has no put-only permission: the bucket lock is what stops this token deleting or
   overwriting dumps, and it can't change lock or lifecycle rules (those need an Admin token). Access key id and
   secret go in `compose.env`; the endpoint is `https://<account-id>.r2.cloudflarestorage.com`.
4. **Restore token**, kept off the server with the age key: permission **Object Read only**, same bucket.
5. **Heartbeat** (recommended): a Better Stack heartbeat or a healthchecks.io check expecting one ping a day with a
   few hours' grace. Its URL goes in `BACKUP_HEARTBEAT_URL`.
6. In `compose.env`: `COMPOSE_PROFILES=backup` and the `BACKUP_*` values (template: `deploy/compose.env.example`).
   Deploy, then take the first backup by hand and check it arrived:
   ```bash
   dc run --rm backup backup.sh
   dc logs backup        # "next backup in …s"
   ```

### Restore drill (monthly)

A backup that hasn't been restored doesn't count. Once a month, on an admin's machine with Docker, the age key file
and the read-only token:

```bash
docker network create restore-drill
docker run -d --name restore-drill-db --network restore-drill -e POSTGRES_PASSWORD=drill \
  -p 127.0.0.1:55432:5432 postgres:16-alpine
cat > drill.env <<'ENV'
BACKUP_S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
BACKUP_S3_BUCKET=gym-saas-test-backups
BACKUP_S3_ACCESS_KEY_ID=<read-only token id>
BACKUP_S3_SECRET_ACCESS_KEY=<read-only token secret>
BACKUP_PREFIX=test/
BACKUP_AGE_IDENTITY=/keys/backup.key
ENV
drill() { docker run --rm --env-file drill.env --network restore-drill \
  -v "$PWD/gym-saas-test-backup.key:/keys/backup.key:ro" ghcr.io/jeeeyk1/gym-saas-backup:<tag> "$@"; }

drill restore.sh --list                                                         # what's there
drill restore.sh --target postgresql://postgres:drill@restore-drill-db:5432/postgres  # restores the newest
```

Then:

1. Compare the row counts it prints with the live ones, from the server:
   `dc run --rm backup restore.sh --counts "postgresql://gym_backup:<GYM_BACKUP_PASSWORD>@postgres/gym_saas"`.
   Tables written since the dump may be a little ahead; nothing should be missing or empty.
2. Point a local API at the copy (`DATABASE_URL=postgresql://postgres:drill@127.0.0.1:55432/postgres`) and run the
   smoke checks: `/api/v1/health` is 200, a staff login works, the member list loads.
3. `docker rm -f restore-drill-db && docker network rm restore-drill`, delete `drill.env`, and record the date, dump name, size and result in
   `docs/progress/`.

`restore.sh` refuses a target that already has tables. Restoring over a live database (disaster recovery) needs
`--overwrite`, which drops and recreates the objects in one transaction (a failure leaves the old data):

```bash
dc stop api                       # nothing writes during the restore
# from the admin machine over Tailscale: restore.sh --target <gym_migrator URL> --object <name> --overwrite
dc up -d                          # db-roles re-applies ownership and grants, then the API starts
```

Ownership and grants are not taken from the dump (`--no-owner --no-privileges`): restore as `gym_migrator` and
redeploy, and `db-roles` puts the grants back.
