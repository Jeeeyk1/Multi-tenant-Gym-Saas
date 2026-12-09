# syntax=docker/dockerfile:1.7
#
# API image. Build from the repo root:
#   docker build -f apps/api/Dockerfile --build-arg NODE_VERSION=$(cat .nvmrc) -t gym-saas-api .
#
# The same image runs the API (default command) and the one-shot migrate step
# (`node db/scripts/apply-migrations.js`, see docker-compose.prod.yml), so a deploy can never
# migrate with SQL files from a different commit than the code it starts.
#
# Multi-arch: nothing here is tied to one CPU. Prisma generates its query engine inside the
# image, so linux-arm64 (test VM) and linux-x64 (production VPS) each get their own.

ARG NODE_VERSION=22

# ─── base: Node + pnpm + openssl ──────────────────────────────────────────────
FROM node:${NODE_VERSION}-bookworm-slim AS base
# Prisma picks its engine from the libssl version it finds, so openssl must be present
# both where the client is generated and where it runs.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
WORKDIR /repo
# pnpm version comes from "packageManager" in package.json, the same one local dev and CI use.
COPY package.json ./
RUN npm install -g "pnpm@$(node -p "require('./package.json').packageManager.split('@')[1]")" \
  && pnpm config set store-dir /pnpm/store

# ─── build: install, compile, then a production-only copy in /out ─────────────
FROM base AS build
# Native modules (bcrypt) fall back to compiling from source when no prebuilt binary exists.
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

# Manifests first, so the install layer is reused until a dependency changes.
COPY pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/admin/package.json apps/admin/
COPY apps/landing/package.json apps/landing/
COPY apps/mobile/package.json apps/mobile/
COPY packages/config/package.json packages/config/
COPY packages/contracts/package.json packages/contracts/
COPY packages/sdk/package.json packages/sdk/
COPY packages/ui/package.json packages/ui/
COPY packages/utils/package.json packages/utils/
# Root (prisma CLI, esbuild via tsx) + the API and anything it depends on.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
  pnpm install --frozen-lockfile --filter gym-saas --filter "@gym-saas/api..."

COPY tsconfig.base.json ./
COPY prisma prisma
COPY db db
COPY apps/api apps/api

RUN pnpm prisma generate \
  && pnpm --filter @gym-saas/api build

# Production dependencies only, in a flat folder with no workspace links.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
  pnpm --filter @gym-saas/api deploy --prod /out \
  && rm -rf /out/src /out/tsconfig.json /out/nest-cli.json /out/.env.example /out/ecosystem.config.js

# The deployed @prisma/client has no generated client yet: generate it against /out, so the
# engine lands next to the client the API actually loads.
RUN mkdir -p /out/prisma \
  && cp prisma/schema.prisma /out/prisma/schema.prisma \
  && ./node_modules/.bin/prisma generate --schema /out/prisma/schema.prisma

# DB scripts (migrate, seeds, admin tools) bundled to plain JS so the runtime image needs no
# tsx or TypeScript. pg and dotenv are bundled in; @prisma/client and bcrypt come from the
# API's own dependencies.
RUN ./node_modules/.bin/esbuild \
    db/scripts/apply-migrations.ts \
    db/scripts/apply-seeds.ts \
    db/scripts/bootstrap-roles.ts \
    db/scripts/reset-admin-mfa.ts \
    db/seeds/seed-exercises.ts \
    db/seeds/seed-admin.ts \
    --bundle --platform=node --target=node20 --outbase=db --outdir=/out/db \
    --external:@prisma/client --external:bcrypt --external:pg-native \
  && cp -r db/migrations /out/db/migrations \
  && cp db/seeds/*.sql /out/db/seeds/ \
  && cp -r db/seeds/data /out/db/seeds/data

# ─── runtime ──────────────────────────────────────────────────────────────────
FROM node:${NODE_VERSION}-bookworm-slim AS runtime
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
# Plain log lines (no ANSI colours) for docker logs and log shipping.
ENV NO_COLOR=1
ENV PORT=9001
ENV API_PREFIX=api/v1
WORKDIR /app
COPY --from=build --chown=root:root /out ./
USER node
EXPOSE 9001
# /health checks Postgres and Redis too, so "unhealthy" means the API can't serve traffic.
HEALTHCHECK --interval=15s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/'+process.env.API_PREFIX+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main.js"]
