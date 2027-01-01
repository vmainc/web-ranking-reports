#!/bin/sh
# Apply one PocketBase JS migration with PocketBase stopped.
# Production mounts apps/pb/pb_migrations read-only and starts with
# pb_migrations_empty, so Admin API schema updates fail with
# "failed to save automigrate file ... read-only file system".
#
# From repo root on the VPS:
#   chmod +x infra/run-pb-migration.sh
#   ./infra/run-pb-migration.sh 1798900000_social_metric_value_optional.js
#
# Back up PocketBase first.
set -e
cd "$(dirname "$0")/.."

MIG_NAME="$1"
if [ -z "$MIG_NAME" ]; then
  echo "Usage: $0 <migration-filename.js>"
  exit 1
fi

MIG_SRC="apps/pb/pb_migrations/$MIG_NAME"
if [ ! -f "$MIG_SRC" ]; then
  echo "Missing $MIG_SRC"
  exit 1
fi

COMPOSE="docker compose --project-directory $(pwd)/infra --env-file $(pwd)/infra/.env -f $(pwd)/infra/docker-compose.yml"

MIGDIR="/tmp/wrr_pb_migration_$$"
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

echo "Done. Applied $MIG_NAME."
