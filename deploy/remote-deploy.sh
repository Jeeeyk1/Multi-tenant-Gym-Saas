#!/usr/bin/env bash
# Deploys one image tag on this server. Run by .github/workflows/deploy.yml over SSH, or by
# hand for a rollback:
#
#   /opt/gym-saas/remote-deploy.sh <image-tag>      e.g. develop-1a2b3c4 or v1.0.0
#
# Expects docker-compose.prod.yml next to this script and the env files described in
# docs/deployment/test-environment.md. The migrate service runs before the API starts; if it
# fails, `up` fails and the running containers stay on the previous version.
set -euo pipefail

TAG="${1:?usage: remote-deploy.sh <image-tag>}"
DIR="$(cd "$(dirname "$0")" && pwd)"
COMPOSE_ENV_FILE="${COMPOSE_ENV_FILE:-/etc/gym-saas/compose.env}"
HEALTH_TIMEOUT_SECONDS="${HEALTH_TIMEOUT_SECONDS:-180}"

log() { echo "[deploy $(date -u +%Y-%m-%dT%H:%M:%SZ)] $*"; }
compose() { IMAGE_TAG="$TAG" docker compose --env-file "$COMPOSE_ENV_FILE" -f "$DIR/docker-compose.prod.yml" "$@"; }

cd "$DIR"
log "deploying $TAG (previous: $(cat current-tag 2>/dev/null || echo none))"

log "pulling images"
compose pull --quiet

log "starting stack (migrate runs first)"
compose up -d --remove-orphans

log "waiting for api, web and admin to report healthy"
deadline=$((SECONDS + HEALTH_TIMEOUT_SECONDS))
while true; do
  states="$(compose ps --format '{{.Service}} {{.Health}}' api web admin)"
  if [ -n "$states" ] && ! grep -qv ' healthy$' <<<"$states"; then
    break
  fi
  if [ "$SECONDS" -ge "$deadline" ]; then
    log "not healthy after ${HEALTH_TIMEOUT_SECONDS}s:"
    echo "$states"
    compose logs --tail 80 migrate api
    log "FAILED. Roll back with: $DIR/remote-deploy.sh $(cat current-tag 2>/dev/null || echo '<previous-tag>')"
    exit 1
  fi
  sleep 5
done

[ -f current-tag ] && cp current-tag previous-tag
echo "$TAG" > current-tag
compose ps
docker image prune -f >/dev/null
log "done: $TAG is live"
