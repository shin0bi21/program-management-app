# shellcheck shell=bash

# Preserve exit status, attempt armed database rollback, then release temporary deployment resources.
# Example: cleanup # invoked by the deployment EXIT trap
cleanup() {
  # 1. Preserve the original exit status and disable recursive cleanup traps.
  local exit_code=$?
  trap - EXIT INT TERM

  # 2. Attempt database restoration only while the migration rollback guard is armed.
  if [ "$ROLLBACK_NEEDED" = true ] && [ -n "$SNAPSHOT" ] && [ -s "$SNAPSHOT" ]; then
    echo ""
    echo "Migration failed — restoring database from pre-migration snapshot..." >&2

    docker exec -i "$DB_CONTAINER" psql -X --set=ON_ERROR_STOP=1 -U "$DB_USER" -d postgres \
      -v dbname="$DB_NAME" <<'SQL' > /dev/null 2>&1 || true
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE datname = :'dbname'
  AND pid <> pg_backend_pid();
SQL

    docker exec "$DB_CONTAINER" psql -U "$DB_USER" -d "$DB_NAME" \
      -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;" \
      > /dev/null 2>&1 || true

    if gunzip -c "$SNAPSHOT" | docker exec -i "$DB_CONTAINER" psql -U "$DB_USER" -d "$DB_NAME"; then
      echo "Database restored."
    else
      echo "ERROR: Restore failed — manual intervention required" >&2
    fi
  fi

  # 3. Remove owned temporary snapshots; keep the flock target inode intact so the OS releases it on exit.
  rm -f "$SNAPSHOT" "$SNAPSHOT_TMP"
  exit "$exit_code"
}
