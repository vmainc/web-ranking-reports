#!/bin/sh
# Apply report_schedules delivery fields with PocketBase stopped.
# Production mounts apps/pb/pb_migrations read-only and starts with
# pb_migrations_empty, so Admin API schema updates fail with
# "failed to save automigrate file ... read-only file system".
#
# From repo root on the VPS:
#   chmod +x infra/run-report-schedules-delivery-migration.sh
#   ./infra/run-report-schedules-delivery-migration.sh
#
# Back up PocketBase first (see docs/DEPLOY_LIVE.md).
set -e
cd "$(dirname "$0")/.."

COMPOSE="docker compose --project-directory $(pwd)/infra --env-file $(pwd)/infra/.env -f $(pwd)/infra/docker-compose.yml"

MIG_SRC="apps/pb/pb_migrations/1798800000_report_schedules_delivery_fields.js"
if [ ! -f "$MIG_SRC" ]; then
  echo "Missing $MIG_SRC"
  exit 1
fi

MIGDIR="/tmp/wrr_report_schedules_delivery_$$"
mkdir -p "$MIGDIR"
cp -f "$MIG_SRC" "$MIGDIR"/
echo "Migrations to apply:"
ls -1 "$MIGDIR"

echo "Stopping pb..."
$COMPOSE stop pb

VOL="infra_pb_data"
if ! docker volume inspect "$VOL" >/dev/null 2>&1; then
  VOL="web-ranking-reports_pb_data"
fi
if ! docker volume inspect "$VOL" >/dev/null 2>&1; then
  echo "Could not find pb_data volume (tried infra_pb_data and web-ranking-reports_pb_data)."
  $COMPOSE start pb || true
  rm -rf "$MIGDIR"
  exit 1
fi

echo "Running migrate up on volume $VOL ..."
docker run --rm \
  -v "$VOL:/pb_data" \
  -v "$MIGDIR:/migrations:ro" \
  --entrypoint /usr/local/bin/pocketbase \
  infra-pb \
  migrate up --dir=/pb_data --migrationsDir=/migrations

rm -rf "$MIGDIR"

echo "Starting pb..."
$COMPOSE start pb

echo "Done. Automated reports Last delivery can persist after the next send."
