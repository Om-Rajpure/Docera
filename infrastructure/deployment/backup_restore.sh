#!/usr/bin/env bash
set -euo pipefail

# Docera PostgreSQL Backup & Restore Verification Script
# Usage:
#   ./backup_restore.sh backup <db_url> <out_file>
#   ./backup_restore.sh verify <dump_file> <scratch_db_url>

CMD="${1:-}"

if [[ "$CMD" == "backup" ]]; then
  DB_URL="${2:?Missing database URL}"
  OUT_FILE="${3:?Missing output dump path}"
  pg_dump --format=custom --no-owner --no-acl "$DB_URL" -f "$OUT_FILE"
  echo "Backup written to $OUT_FILE"
elif [[ "$CMD" == "verify" ]]; then
  DUMP_FILE="${2:?Missing dump file}"
  SCRATCH_URL="${3:?Missing scratch database URL}"
  pg_restore --clean --if-exists --no-owner --no-acl -d "$SCRATCH_URL" "$DUMP_FILE"
  psql "$SCRATCH_URL" -c "SELECT count(*) AS clinics FROM clinics; SELECT count(*) AS sessions FROM queue_sessions;"
  echo "Backup restore drill passed."
else
  echo "Usage: $0 {backup <db_url> <out_file>|verify <dump_file> <scratch_db_url>}"
  exit 1
fi
