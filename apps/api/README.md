# @gym-saas/api

NestJS REST API for the FitOps platform.

## Local development

```bash
# From the repo root, start only the API:
pnpm dev:api

# Or from this directory:
pnpm dev
```

API runs at `http://localhost:9001/api/v1`.
Health endpoint: `GET /api/health`

## Environment

Copy `.env.example` to `.env` and adjust as needed.
Required variables: `DATABASE_URL`, `REDIS_URL`.

## Architecture

```
src/
  main.ts           Bootstrap, global pipes/filters/interceptors
  app.module.ts     Root module, config validation
  config/           Typed config namespaces (app, database, redis)
  common/
    filters/        GlobalExceptionFilter — catches all unhandled exceptions
    interceptors/   LoggingInterceptor — logs method, path, duration
  modules/
    health/         GET /health — terminus memory check
```

Future feature modules follow the layered pattern:

```
modules/<feature>/
  application/    Use cases, commands, queries
  domain/         Entities, value objects, domain services
  infrastructure/ Repositories, external adapters (Prisma, Redis, …)
  presentation/   Controllers, DTOs, guards
```

## Build

```bash
pnpm build   # nest build → dist/
pnpm start   # node dist/main
```

## Docker image

`Dockerfile` (build from the repo root) produces the image used in test and production. It also contains the DB
scripts as plain JS, so the compose `migrate` service runs `node db/scripts/apply-migrations.js`,
`node db/scripts/apply-seeds.js` and `node db/seeds/seed-exercises.js` from the same image before the API starts.
See `docs/deployment/test-environment.md`.

```bash
docker build -f apps/api/Dockerfile --build-arg NODE_VERSION=$(cat .nvmrc) -t gym-saas-api .
```

