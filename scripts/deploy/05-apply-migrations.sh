# shellcheck shell=bash disable=SC2034
# Database migration phase: snapshot → status → apply → status.
# ROLLBACK_NEEDED arms automatic restoration in cleanup around apply and post-status.

# Apply pending migrations with rollback armed, or only validate history when no migration files changed.
# Example: apply_migrations # clears ROLLBACK_NEEDED only after post-status succeeds
apply_migrations() {
  if [ "$MIGRATIONS_CHANGED" = false ]; then
    require_database
    echo ""
    echo "No migration files changed; validating current migration status..."
    run_migration_status
    return
  fi

  take_database_snapshot

  echo ""
  echo "Checking migration status before apply..."
  run_migration_status

  echo ""
  echo "Applying pending migrations..."
  ROLLBACK_NEEDED=true
  run_schema_update

  echo ""
  echo "Checking migration status after apply..."
  run_migration_status
  ROLLBACK_NEEDED=false
}

# Export and verify a private rollback archive; cleanup owns SNAPSHOT and SNAPSHOT_TMP.
# Example: take_database_snapshot
take_database_snapshot() {
  require_database

  echo ""
  echo "Taking pre-migration snapshot..."
  # Create both paths via mktemp (0600) so the production dump is never world-readable.
  SNAPSHOT="$(mktemp "${TMPDIR:-/tmp}/migration-snapshot.XXXXXX.sql.gz")"
  SNAPSHOT_TMP="$(mktemp "${TMPDIR:-/tmp}/migration-snapshot.XXXXXX.tmp")"
  docker exec "$DB_CONTAINER" pg_dump --clean --if-exists -U "$DB_USER" "$DB_NAME" | gzip > "$SNAPSHOT_TMP"

  if ! gzip -t "$SNAPSHOT_TMP" 2>/dev/null || [ ! -s "$SNAPSHOT_TMP" ]; then
    echo "ERROR: Snapshot is empty or corrupt — aborting" >&2
    exit 1
  fi

  mv "$SNAPSHOT_TMP" "$SNAPSHOT"
  echo "Snapshot saved and verified."
}

# Require database configuration and a running database container before database work.
# Example: require_database
require_database() {
  : "${DB_USER:?DB_USER not set — check .env}"
  : "${DB_NAME:?DB_NAME not set — check .env}"

  if [ "$(docker inspect -f '{{.State.Running}}' "$DB_CONTAINER" 2>/dev/null || true)" != true ]; then
    echo "ERROR: DB container '$DB_CONTAINER' is not running" >&2
    exit 1
  fi
}

# Run the production schema updater inside an ephemeral backend container.
# Example: run_schema_update --dry-run
run_schema_update() {
  docker compose run --rm --no-deps -e NODE_ENV=production backend node dist/db/scripts/update-schemas.js "$@"
}

# Validate production migration history without applying pending migrations.
# Example: run_migration_status
run_migration_status() {
  run_schema_update --dry-run
}
