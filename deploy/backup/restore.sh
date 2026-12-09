#!/usr/bin/env bash
# Restores an encrypted backup made by backup.sh. Run it where the age private key is (an admin's
# machine, never the server), usually from the backup image:
#
#   restore.sh --list                                   list the backups in the bucket
#   restore.sh --target <postgres-url> [--object <name> | --file <path.dump.age>] [--overwrite]
#   restore.sh --counts <postgres-url>                  row count of every table (compare source and copy)
#
# Without --object/--file it restores the newest backup under BACKUP_PREFIX. The target database must
# be empty; --overwrite drops and replaces the objects in a database that already has tables (the
# disaster-recovery path, never needed for the drill). Ownership and grants are not restored: objects
# belong to the user in the target URL. For a real restore, connect as gym_migrator and redeploy
# afterwards so db-roles re-applies the grants.
#
# Environment:
#   BACKUP_AGE_IDENTITY        path to the age private key file
#   BACKUP_S3_ENDPOINT, BACKUP_S3_BUCKET, BACKUP_S3_ACCESS_KEY_ID, BACKUP_S3_SECRET_ACCESS_KEY,
#   BACKUP_S3_PROVIDER, BACKUP_PREFIX   as for backup.sh (a read-only token is enough)
#   BACKUP_WORK_DIR            scratch folder for the download (default: a new temp dir)
set -euo pipefail

log() { echo "[restore $(date -u +%Y-%m-%dT%H:%M:%SZ)] $*" >&2; }
die() { log "ERROR: $*"; exit 1; }
usage() { sed -n '2,20p' "$0" | sed 's/^# \{0,1\}//'; exit 2; }

TARGET="" OBJECT="" FILE="" OVERWRITE=false MODE=restore COUNTS_URL=""
while [ $# -gt 0 ]; do
  case "$1" in
    --target) TARGET="${2:?}"; shift 2 ;;
    --object) OBJECT="${2:?}"; shift 2 ;;
    --file) FILE="${2:?}"; shift 2 ;;
    --overwrite) OVERWRITE=true; shift ;;
    --list) MODE=list; shift ;;
    --counts) MODE=counts; COUNTS_URL="${2:?}"; shift 2 ;;
    -h|--help) usage ;;
    *) echo "unknown option: $1" >&2; usage ;;
  esac
done

row_counts() {
  # One "table<TAB>rows" line per table in public, sorted by name.
  psql "$1" -X -At -v ON_ERROR_STOP=1 -F $'\t' <<'SQL'
SELECT format('SELECT %L, count(*) FROM %I.%I', tablename, schemaname, tablename)
FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename
\gexec
SQL
}

if [ "$MODE" = counts ]; then
  row_counts "$COUNTS_URL"
  exit 0
fi

BACKUP_PREFIX="${BACKUP_PREFIX:-}"
setup_remote() {
  : "${BACKUP_S3_ENDPOINT:?}" "${BACKUP_S3_BUCKET:?}" "${BACKUP_S3_ACCESS_KEY_ID:?}" "${BACKUP_S3_SECRET_ACCESS_KEY:?}"
  export RCLONE_CONFIG_STORE_TYPE=s3
  export RCLONE_CONFIG_STORE_PROVIDER="${BACKUP_S3_PROVIDER:-Cloudflare}"
  export RCLONE_CONFIG_STORE_ENDPOINT="$BACKUP_S3_ENDPOINT"
  export RCLONE_CONFIG_STORE_ACCESS_KEY_ID="$BACKUP_S3_ACCESS_KEY_ID"
  export RCLONE_CONFIG_STORE_SECRET_ACCESS_KEY="$BACKUP_S3_SECRET_ACCESS_KEY"
  export RCLONE_CONFIG_STORE_REGION="${BACKUP_S3_REGION:-auto}"
  export RCLONE_CONFIG_STORE_NO_CHECK_BUCKET=true
  REMOTE="store:${BACKUP_S3_BUCKET}/${BACKUP_PREFIX}"
}

list_backups() {
  # Names carry a UTC timestamp, so lexical order is chronological.
  rclone lsf --files-only --include '*.dump.age' "$REMOTE" | sort
}

if [ "$MODE" = list ]; then
  setup_remote
  list_backups
  exit 0
fi

[ -n "$TARGET" ] || usage
[ -n "$OBJECT" ] && [ -n "$FILE" ] && die "use --object or --file, not both"
: "${BACKUP_AGE_IDENTITY:?set BACKUP_AGE_IDENTITY to the age private key file}"
[ -r "$BACKUP_AGE_IDENTITY" ] || die "can't read $BACKUP_AGE_IDENTITY"

# Refuse before downloading anything: the target must be empty unless --overwrite.
existing="$(psql "$TARGET" -X -At -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'")" \
  || die "can't connect to the target database"
target_db="$(psql "$TARGET" -X -At -c 'SELECT current_database()')"
if [ "$existing" -gt 0 ] && [ "$OVERWRITE" != true ]; then
  die "target database '$target_db' already has $existing tables. Restore into an empty database, or pass --overwrite to replace them (destroys the current data)."
fi

WORK="${BACKUP_WORK_DIR:-$(mktemp -d)}"
mkdir -p "$WORK"
# The decrypted dump is plaintext personal data: always remove it.
trap 'rm -f "$WORK/restore.dump" "$WORK/download.dump.age"' EXIT

if [ -z "$FILE" ]; then
  setup_remote
  if [ -z "$OBJECT" ]; then
    OBJECT="$(list_backups | tail -n 1)"
    [ -n "$OBJECT" ] || die "no backups under $REMOTE"
  fi
  log "downloading ${BACKUP_PREFIX}${OBJECT}"
  rclone copyto --retries 5 "${REMOTE}${OBJECT}" "$WORK/download.dump.age"
  FILE="$WORK/download.dump.age"
fi

log "decrypting"
age --decrypt --identity "$BACKUP_AGE_IDENTITY" --output "$WORK/restore.dump" "$FILE"
pg_restore --list "$WORK/restore.dump" > /dev/null || die "the decrypted file is not a valid pg_dump archive"

# --single-transaction: a failed restore leaves the target as it was.
restore_args=(--no-owner --no-privileges --exit-on-error --single-transaction --dbname "$TARGET")
if [ "$existing" -gt 0 ]; then
  log "OVERWRITING $existing tables in '$target_db'"
  restore_args+=(--clean --if-exists)
fi

log "restoring into '$target_db'"
pg_restore "${restore_args[@]}" "$WORK/restore.dump"
log "done. Row counts:"
row_counts "$TARGET"
