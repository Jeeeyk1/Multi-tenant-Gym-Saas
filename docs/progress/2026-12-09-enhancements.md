# Progress — 2026-12-09 (enhancements)

## Session summary

Deploy readiness for the test environment (launch plan F1–F5, A7, part of A8), on branch `chore/deploy-readiness`
from `develop` at 91deec2. Images, compose stack, deploy workflow, Sentry, push-cron lock, mobile config, env
examples and the test environment runbook. Nothing pushed; eight local commits.

---

## Completed

1. **Dockerfiles** (`apps/{api,web,admin}/Dockerfile`, `.dockerignore`). node:22-bookworm-slim, `USER node`, health
   checks. API: filtered install, `pnpm deploy --prod`, Prisma client generated in the image, DB scripts bundled
   with esbuild so the same image runs migrations. Web/admin: Next.js `output: 'standalone'`, new `/api/health`.
   Built locally on arm64 (api 628 MB before Sentry, 769 MB after; web 498 MB; admin 495 MB, as reported by
   `docker image ls`) and the API also for amd64 (Prisma `debian-openssl-3.0.x` engine, bcrypt loads). API booted
   against its own Postgres/Redis: `/api/v1/health` 200.
2. **`docker-compose.prod.yml`** + `deploy/compose.env.example`, `deploy/api.env.example`. Postgres 16 and Redis 7
   on an internal network, no published ports, Redis ACL user (default user off, flush/config/debug/keys denied),
   one-shot `migrate` before the API, 2 API replicas, web, admin, cloudflared. Read-only root filesystems, log
   rotation. Brought up locally under project `gymsaas-deploytest` and checked: all healthy, web→api 200, web can't
   resolve postgres, FLUSHALL refused, default Redis user refused, nothing on host port 5432; torn down with `-v`.
3. **`.github/workflows/deploy.yml`**: develop → `test`, `v*` tag on main → `production` (approval on the
   environment), manual run redeploys a tag. Native amd64 + arm64 runners, push by digest, one multi-arch tag.
   Actions pinned to SHAs. Skips deploy with a notice when `DEPLOY_HOST/USER/SSH_KEY` are unset. `actionlint` clean.
   `deploy/remote-deploy.sh` (shellcheck clean) exercised locally twice (pull step skipped).
4. **Sentry** in API (`@sentry/nestjs` 11), web/admin (`@sentry/nextjs` 11), mobile (`@sentry/react-native` 7.2,
   lazy-loaded). Off without a DSN. API reports ≥500 from the exception filter only, with the request id. Checked
   against a local capture endpoint: a 500 on `/auth/gym/login` arrived tagged and without password, JWT, cookie,
   email or query token.
5. **Push crons take the Redis lock** (attendance reminder, membership expiry warning), holding it for the TTL.
   Specs for both jobs and `CronLockService`.
6. **Mobile config**: `src/constants/env.ts`, no localhost fallbacks in release builds (error screen instead),
   EAS `test`/`test-apk`/`production` profiles with URLs from EAS environment variables, dev URL fixed to `/api/v1`,
   `app.config.ts` with `APP_BUNDLE_ID` (default unchanged) and a build-time check for https URLs.
7. **`.env.example`** files complete for api (root), web, admin, landing, mobile.
8. **Docs**: `docs/deployment/test-environment.md` (new runbook); `first-time-setup.md` marked superseded and kept
   as the manual alternative; cron, logging/observability, infra security, READMEs updated.

## Decisions

- **Two API containers instead of PM2 cluster or node cluster in one container.** One process per container, Docker
  restarts a crashed one, Docker DNS spreads `api:9001` over both. Safe because crons lock in Redis, Socket.IO uses
  the Redis adapter and every client connects websocket-only (no sticky sessions needed).
- **Migrations run from the API image** (bundled JS), not a separate tools image, so a deploy can't migrate with SQL
  from another commit. `MIGRATE_DATABASE_URL` is already honoured for the future `gym_migrator` role (F6).
- **Two env files**: `compose.env` (passwords, tunnel token, tag; compose builds `DATABASE_URL`/`REDIS_URL` from
  them) and `api.env` (app settings). Each secret is written once and Postgres/Redis/cloudflared don't see the API's
  provider keys.
- **No `binaryTargets`** in `schema.prisma`: the client is generated inside each per-arch image.
- **Web image is built per environment** (`NEXT_PUBLIC_*` are compiled in); values come from repository variables
  `TEST_…` / `PRODUCTION_…` so the build job doesn't need the protected environment (which would ask for approval
  twice). Admin is environment-agnostic.
- **Push jobs hold the lock until it expires** (`holdUntilExpiry`) because a push can't be undone.
- **Sentry v11 has no `sendDefaultPii`**; its `dataCollection` switches are set to collect nothing personal, plus a
  `beforeSend` scrubber. Health probe 503s are not reported (they would flood the quota during an outage).
- **first-time-setup.md kept as "alternative"**, not deleted: still useful for a box without Docker.

## Files

- New: `.dockerignore`, `apps/{api,web,admin}/Dockerfile`, `docker-compose.prod.yml`, `deploy/{compose,api}.env.example`,
  `deploy/remote-deploy.sh`, `.github/workflows/deploy.yml`, `apps/{web,admin}/src/app/api/health/route.ts`,
  `apps/api/src/instrument.ts`, `apps/api/src/common/observability/sentry{,.spec}.ts`,
  `apps/{web,admin}/src/instrumentation{,-client}.ts`, `apps/{web,admin}/src/lib/sentry-options.ts`,
  `apps/mobile/src/lib/error-reporting.ts`, `apps/mobile/src/constants/env.ts`,
  `apps/mobile/src/components/ConfigErrorScreen.tsx`, `apps/mobile/app.config.ts`,
  `apps/api/src/cron/shared/cron-lock.service.spec.ts`, `apps/api/src/modules/notifications/jobs/*.spec.ts`,
  `apps/{admin,landing}/.env.example`, `docs/deployment/test-environment.md`.
- Changed: `apps/{web,admin}/next.config.ts`, `apps/admin/package.json` (declares `@gym-saas/contracts`), Sentry
  deps in api/web/admin/mobile `package.json`, `pnpm-lock.yaml`, `apps/api/src/{main.ts,app.module.ts}`, the
  exception filter + spec, `config/cron.config.ts`, `cron/shared/cron-lock.service.ts`, notifications jobs and
  module, mobile `api.ts`, chat screens, `brand.ts`, `_layout.tsx`, `eas.json`, READMEs, `.env.example`,
  `apps/{web,mobile}/.env.example`, `docs/03-engineering/{cron-jobs,logging-and-observability}.md`,
  `docs/deployment/{first-time-setup,infrastructure-security}.md`.

## Not done / not verified

- The deploy workflow has not run (no server yet); GHCR push, native arm64 runners and the SSH/Tailscale path are
  unverified. Web/admin images were not built for amd64 locally (only the API was).
- Web/admin Sentry: compiled and the DSN is in the browser bundle, but no event was sent end to end. The standalone
  server logs a Sentry warning that `@sentry/server-runtime-injection` wasn't traced; it only affects tracing spans
  (off). Source map upload (web, admin, mobile) not wired.
- Mobile: no simulator run and no `pod install`. `ios/Podfile.lock` is now behind `package.json` (Sentry RN); the
  next native rebuild picks it up. EAS builds not run.
- Postgres least-privilege roles (F6), backups (F7), Trivy scan in the workflow: not started.

## Next session

1. Decide the test domain, then: Cloudflare zone + tunnel, Oracle VM per the runbook, GitHub environments, secrets
   and `TEST_*` variables; merge this branch to `develop` and watch the first deploy.
2. F6 (roles: point `MIGRATE_DATABASE_URL` at `gym_migrator`), F7 (encrypted backups to R2 + restore drill).
3. Sentry projects and DSNs per environment; source maps for web/admin.
4. Bundle ID decision (A8): set `APP_BUNDLE_ID`, regenerate `ios/` with prebuild.

---

# Session 2 — Postgres roles, backups, landing chat pricing (F6, F7)

Branch `chore/backups-and-db-roles` from `develop` at 83acc4e. Three local commits, nothing pushed.

## Completed

1. **Least-privilege Postgres roles** (`db/scripts/bootstrap-roles.ts`, compose `db-roles` step). `gym_migrator` owns
   the database, `public` and every app object and runs `migrate`; `gym_app` is the API (DML and sequences only, no
   DDL, `statement_timeout = 30s`); `gym_backup` is read-only. The step runs as the superuser before `migrate` on
   every deploy, idempotently: creates the roles, sets passwords from `compose.env`, moves stray ownership to
   `gym_migrator`, grants on existing objects and sets `ALTER DEFAULT PRIVILEGES FOR ROLE gym_migrator` for future
   tables and sequences. Compose builds the `gym_app` (API) and `gym_migrator` (migrate) URLs from
   `GYM_*_PASSWORD`; `MIGRATE_DATABASE_URL` removed from `api.env`. `pnpm db:bootstrap-roles` for manual installs.
2. **Backups and restore** (`deploy/backup/`). `backup.sh`: `pg_dump -Fc` as `gym_backup` → `age` to a public key →
   rclone upload → size check → optional heartbeat. `--daily` loop in a compose `backup` service
   (`COMPOSE_PROFILES=backup`, own outbound network). `restore.sh`: list, restore newest or a named dump, refuses a
   non-empty target without `--overwrite`, one transaction, row counts. Image `gym-saas-backup` added to the deploy
   workflow. Runbook §14 covers R2 bucket lock, lifecycle, tokens and the monthly drill.
3. **Landing chat pricing**: it already priced from `saas_plans` (the "Starter/Pro" audit note was stale; Starter,
   Standard and Pro are the current cards from migration 0050). Added `ListPublicPlansUseCase`, cached 60 s, used by
   both `GET /public/plans` and the chat. Specs for the cache and for "only DB plans are quoted".

### Local proof (throwaway compose project `gymsaas-f6proof`, no published ports, `down -v` after)

- Upgrade path: migrated as the superuser first (68 tables owned by `gym`), then `up api`: db-roles moved all 68
  tables and all sequences to `gym_migrator`, database owner `gym_migrator`; migrate ran as `gym_migrator`; API
  healthy, `/api/v1/health` 200, its connection shows as `gym_app` in `pg_stat_activity`.
- Write through the API: `POST /public/signup-requests` 201 and the row exists. `GET /public/plans` 200
  (Starter 2499, Standard 3999, Pro 6999).
- `gym_app`: `CREATE TABLE` → permission denied for schema public; `ALTER TABLE` → must be owner;
  `statement_timeout` 30s and `pg_sleep(31)` cancelled; not superuser/createdb/createrole; `UPDATE` works.
- `gym_backup`: `DELETE` → read-only transaction; `pg_dump -Fc` works (436 KB).
- Default privileges: a table created by `gym_migrator` was immediately writable by `gym_app` and readable by
  `gym_backup`.
- Fresh volume: db-roles then all 71 migrations as `gym_migrator` (pgcrypto/uuid-ossp created by it as trusted
  extensions), 68 tables owned by `gym_migrator`, health 200, `gym_app` CREATE refused, `gym_backup` dump OK;
  second db-roles run idempotent.
- Backup with MinIO (Chainguard image) standing in for R2 and a generated age keypair: wrong bucket and wrong DB
  password both fail with `FAILED (exit 1)` and upload nothing; real run uploaded
  `test/gym_saas-…dump.age` (age header confirmed). Restore into a scratch Postgres: 68 tables, 1,108 rows, row
  counts identical to the source (`diff` clean). Second restore refused (target has 68 tables); `--overwrite`
  worked; a wrong key fails to decrypt. The `--daily` loop fired at the set minute and re-armed for 86,400 s.

## Decisions

- **Roles in a bootstrap step, not migration 0075.** Roles are cluster-level and migrations run as `gym_migrator`,
  which can't create roles. Running it on every deploy (not `docker-entrypoint-initdb.d`, which only runs on an
  empty volume) also handles the existing test database, password rotation and ownership drift with no manual SQL.
  It lives in the API image (bundled JS, like migrate), so nothing extra is copied to the server. 0075 unused.
- **Explicit grants + default privileges for `gym_backup`** rather than `pg_read_all_data`, as specified; narrower
  (public schema only). `default_transaction_read_only` on top.
- **rclone over aws-cli**: one static binary from Alpine, configured entirely from env vars, smaller image.
- **Schedule as a loop in the container** rather than a host systemd timer: nothing to install on the host, it
  ships and restarts with the stack. Missed or failed nights are caught by the heartbeat.
- **Encrypted file staged on a volume, then uploaded** (not streamed): a dump that fails half way is never uploaded,
  which matters because the bucket lock would keep a truncated "latest" for 30 days.
- **R2 token: Object Read & Write, bucket-scoped**; R2 has no put-only permission, so a **bucket lock (30 days)**
  provides "can't delete", with a lifecycle rule at 31 days.
- **Backup service behind a compose profile**, and its `BACKUP_*` values optional in compose (compose interpolates
  disabled services too); `backup.sh` refuses to start without them.
- **Public plans cache: 60 s TTL, no invalidation from admin plan edits** (same trade as resolve-code), to avoid
  coupling the admin module to the public cache key.

## Files

- New: `db/scripts/bootstrap-roles.ts`, `deploy/backup/{Dockerfile,backup.sh,restore.sh}`,
  `apps/api/src/modules/public/application/use-cases/list-public-plans.use-case{,.spec}.ts`.
- Changed: `docker-compose.prod.yml`, `apps/api/Dockerfile`, `.dockerignore`, `.github/workflows/deploy.yml`,
  `package.json`, `deploy/{compose,api}.env.example`, public controller, module, landing chat use case + spec,
  `docs/deployment/{test-environment,infrastructure-security,first-time-setup}.md`,
  `docs/03-engineering/migration-workflow.md`.

## Not done / not verified

- Real R2 (bucket lock, lifecycle, token scopes) and a real heartbeat endpoint: documented, not exercised. MinIO
  stood in for R2 with root credentials, so the write-only/lock behaviour was not tested.
- Docker Hub pulls hang on this machine (Docker Desktop proxy), so the proof images were built from copies of the
  Dockerfiles without the `# syntax=docker/dockerfile:1.7` line, with `node:22-bookworm-slim` fetched from ECR
  Public via crane. The committed Dockerfiles are unchanged apart from the bootstrap script line; CI builds them
  normally. Community MinIO binaries/images are no longer published; Chainguard's MinIO image was used.
- The deploy workflow's new `backup` matrix entry has not run; amd64 build of the backup image not tried locally.
- Long queries under `statement_timeout = 30s`: no API path was profiled; reports or AI-insights queries over a large
  gym are the most likely to hit it.

## Next session

1. Create the R2 bucket, lock and lifecycle rules, both tokens and the age keypair per environment; fill
   `compose.env`; first backup and restore drill on the test server.
2. On the test server: add the three `GYM_*_PASSWORD` values before deploying this branch (the deploy fails fast
   without them), then run the checks in runbook §13.
3. Heartbeat monitor (Better Stack or healthchecks.io) for `BACKUP_HEARTBEAT_URL`.
