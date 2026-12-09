#!/usr/bin/env bash
# Encrypted Postgres backup to S3-compatible storage (Cloudflare R2 in test and production).
#
#   backup.sh            one backup now
#   backup.sh --daily    run forever, one backup a day at BACKUP_TIME_UTC (the compose `backup` service)
#
# Each run: pg_dump -Fc as gym_backup → age-encrypt to BACKUP_AGE_RECIPIENT (public key; the private
# key never touches the server) → upload → check the uploaded size. The plaintext dump never touches
# the disk. Deleting old dumps is the bucket's job (lifecycle rule), not this script's: the token it
# uses can't delete inside the lock window. See docs/deployment/test-environment.md §13.
#
# Environment:
#   PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE   libpq connection (PGUSER=gym_backup)
#   BACKUP_AGE_RECIPIENT       age public key (age1...)
#   BACKUP_S3_ENDPOINT         https://<account-id>.r2.cloudflarestorage.com
#   BACKUP_S3_BUCKET           bucket name
#   BACKUP_S3_ACCESS_KEY_ID, BACKUP_S3_SECRET_ACCESS_KEY   bucket-scoped token
#   BACKUP_S3_PROVIDER         rclone S3 provider (default Cloudflare; Minio for local tests)
#   BACKUP_PREFIX              folder inside the bucket, e.g. test/ or production/ (default: none)
#   BACKUP_TIME_UTC            HH:MM for --daily (default 19:00 = 03:00 Asia/Manila)
#   BACKUP_HEARTBEAT_URL       optional; pinged on success, <url>/fail on failure (healthchecks.io,
#                              Better Stack heartbeats), so a missed backup raises an alert
#   BACKUP_WORK_DIR            where the encrypted file is staged before upload (default /work)
set -euo pipefail

log() { echo "[backup $(date -u +%Y-%m-%dT%H:%M:%SZ)] $*"; }

: "${PGHOST:?}" "${PGUSER:?}" "${PGPASSWORD:?}" "${PGDATABASE:?}"
: "${BACKUP_AGE_RECIPIENT:?set BACKUP_AGE_RECIPIENT (age public key)}"
: "${BACKUP_S3_ENDPOINT:?}" "${BACKUP_S3_BUCKET:?}" "${BACKUP_S3_ACCESS_KEY_ID:?}" "${BACKUP_S3_SECRET_ACCESS_KEY:?}"
BACKUP_PREFIX="${BACKUP_PREFIX:-}"
BACKUP_TIME_UTC="${BACKUP_TIME_UTC:-19:00}"
BACKUP_WORK_DIR="${BACKUP_WORK_DIR:-/work}"

# rclone reads its remote from the environment: no config file with the key in it.
export RCLONE_CONFIG_STORE_TYPE=s3
export RCLONE_CONFIG_STORE_PROVIDER="${BACKUP_S3_PROVIDER:-Cloudflare}"
export RCLONE_CONFIG_STORE_ENDPOINT="$BACKUP_S3_ENDPOINT"
export RCLONE_CONFIG_STORE_ACCESS_KEY_ID="$BACKUP_S3_ACCESS_KEY_ID"
export RCLONE_CONFIG_STORE_SECRET_ACCESS_KEY="$BACKUP_S3_SECRET_ACCESS_KEY"
export RCLONE_CONFIG_STORE_REGION="${BACKUP_S3_REGION:-auto}"
# The token is scoped to objects; it can't create or inspect the bucket itself.
export RCLONE_CONFIG_STORE_NO_CHECK_BUCKET=true

heartbeat() {
  [ -n "${BACKUP_HEARTBEAT_URL:-}" ] || return 0
  curl -fsS -m 10 --retry 3 -o /dev/null "${BACKUP_HEARTBEAT_URL}$1" || log "heartbeat ping failed"
}

backup_once() {
  local stamp name file object local_bytes remote_bytes
  stamp="$(date -u +%Y%m%dT%H%M%SZ)"
  name="${PGDATABASE}-${stamp}.dump.age"
  file="${BACKUP_WORK_DIR}/${name}"
  object="store:${BACKUP_S3_BUCKET}/${BACKUP_PREFIX}${name}"

  mkdir -p "$BACKUP_WORK_DIR"
  # Leftovers from a run that died half way.
  find "$BACKUP_WORK_DIR" -maxdepth 1 -name '*.dump.age' -type f -delete

  log "dumping ${PGDATABASE} on ${PGHOST} as ${PGUSER}"
  # pipefail: if pg_dump fails, the run fails and nothing is uploaded.
  pg_dump --format=custom --compress=6 --no-password | age --encrypt --recipient "$BACKUP_AGE_RECIPIENT" --output "$file"
  local_bytes="$(wc -c < "$file" | tr -d ' ')"

  log "uploading ${BACKUP_PREFIX}${name} (${local_bytes} bytes)"
  rclone copyto --retries 5 --low-level-retries 10 "$file" "$object"
  remote_bytes="$(rclone size --json "$object" | sed -n 's/.*"bytes":\([0-9]*\).*/\1/p')"
  rm -f "$file"

  if [ "$remote_bytes" != "$local_bytes" ]; then
    log "uploaded size ${remote_bytes:-unknown} != local size ${local_bytes}"
    return 1
  fi
  log "done: ${BACKUP_PREFIX}${name}"
}

run_and_report() {
  local status
  # Not `if backup_once` or `backup_once || …`: bash ignores set -e inside anything used as a
  # condition, which would let a failed dump or upload carry on to the next step. A standalone
  # subshell with its own set -e stops at the first failure.
  set +e
  ( set -e; backup_once )
  status=$?
  set -e
  if [ "$status" -eq 0 ]; then
    heartbeat ""
  else
    log "FAILED (exit $status)"
    heartbeat "/fail"
    return 1
  fi
}

seconds_until() {
  local hh mm now target
  hh="${1%%:*}"; mm="${1##*:}"
  now="$(date -u +%s)"
  target=$(( now - now % 86400 + 10#$hh * 3600 + 10#$mm * 60 ))
  [ "$target" -gt "$now" ] || target=$(( target + 86400 ))
  echo $(( target - now ))
}

case "${1:-}" in
  --daily)
    log "scheduled daily at ${BACKUP_TIME_UTC} UTC to ${BACKUP_S3_BUCKET}/${BACKUP_PREFIX}"
    while true; do
      wait_seconds="$(seconds_until "$BACKUP_TIME_UTC")"
      log "next backup in ${wait_seconds}s"
      sleep "$wait_seconds"
      # A failed night is reported (heartbeat, logs) and the loop carries on to the next one.
      run_and_report || true
    done
    ;;
  "")
    run_and_report
    ;;
  *)
    echo "usage: backup.sh [--daily]" >&2
    exit 2
    ;;
esac
