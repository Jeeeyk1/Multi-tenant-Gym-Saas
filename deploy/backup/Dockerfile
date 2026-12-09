# syntax=docker/dockerfile:1.7
#
# Backup image: pg_dump/pg_restore (same major version as the server), age and rclone.
# Build from the repo root:
#   docker build -f deploy/backup/Dockerfile -t gym-saas-backup .
#
# Runs the nightly backup loop in docker-compose.prod.yml (`backup.sh --daily`) and the restore
# drill on an admin's machine (`restore.sh`). See docs/deployment/test-environment.md §13.
FROM postgres:16-alpine

RUN apk add --no-cache age rclone bash curl ca-certificates \
  && install -d -o postgres -g postgres -m 0700 /work

COPY --chmod=0755 deploy/backup/backup.sh deploy/backup/restore.sh /usr/local/bin/

# The image's postgres user (uid 70); nothing here needs root.
USER postgres
WORKDIR /work
ENTRYPOINT []
CMD ["backup.sh", "--daily"]
