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
