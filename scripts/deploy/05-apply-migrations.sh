# shellcheck shell=bash disable=SC2034
# Database migration phase: snapshot → status → apply → status.
# ROLLBACK_NEEDED arms automatic restoration in cleanup around apply and post-status.

DB_CONTAINER="myapp_db"

# This deploy's snapshot, its unfinished dump, and whether cleanup must restore from it.
SNAPSHOT=""
SNAPSHOT_TMP=""
ROLLBACK_NEEDED=false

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

# Rebuild the database from the pre-migration snapshot; a failed restore needs manual intervention.
# Example: restore_database # called by cleanup while ROLLBACK_NEEDED is true
restore_database() {
  echo ""
  echo "Migration failed — restoring database from pre-migration snapshot..." >&2

  docker exec -i "$DB_CONTAINER" psql -X --set=ON_ERROR_STOP=1 -U "$DB_USER" -d postgres \
    -v dbname="$DB_NAME" <<'SQL' > /dev/null 2>&1 || true
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE datname = :'dbname'
  AND pid <> pg_backend_pid();
SQL

  if docker exec -e PGOPTIONS='--client-min-messages=warning' "$DB_CONTAINER" \
      psql -X -q --set=ON_ERROR_STOP=1 -U "$DB_USER" -d "$DB_NAME" \
      -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;" \
    && gunzip -c "$SNAPSHOT" | docker exec -i "$DB_CONTAINER" psql -X --set=ON_ERROR_STOP=1 -U "$DB_USER" -d "$DB_NAME"; then
    echo "Database restored."
  else
    echo "ERROR: Restore failed — manual intervention required" >&2
  fi
}

# Export and verify a private snapshot. main deletes it once the deploy passes; a failed deploy keeps it.
# Example: take_database_snapshot # ~/deploy-snapshots/20261231T051200Z.sql.gz
take_database_snapshot() {
  require_database

  echo ""
  echo "Taking pre-migration snapshot..."
  SNAPSHOT="$HOME/deploy-snapshots/$(date -u +%Y%m%dT%H%M%SZ).sql.gz"
  SNAPSHOT_TMP="$SNAPSHOT.tmp"
  # The umask keeps the folder and the production dump owner-only.
  (
    umask 077
    mkdir -p "$HOME/deploy-snapshots"
    docker exec "$DB_CONTAINER" pg_dump --clean --if-exists -U "$DB_USER" "$DB_NAME" | gzip > "$SNAPSHOT_TMP"
  )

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
