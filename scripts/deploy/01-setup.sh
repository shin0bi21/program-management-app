# shellcheck shell=bash disable=SC2034
# Defaults, CLI argument validation, deploy lock, logging, and EXIT cleanup.

REPO_ROOT="${DEPLOY_REPO_ROOT:-$(cd "$DEPLOY_PARTS_DIR/../.." && pwd)}"
LOCKFILE="${DEPLOY_LOCKFILE:-/tmp/myapp-deploy.lock}"
LOGFILE="${DEPLOY_LOG:-./logs/deploy.log}"
STATE_DIR="${DEPLOY_STATE_DIR:-./.deploy-state}"
DB_CONTAINER="myapp_db"

# Target and last successfully deployed component revisions.
TARGET_SHA=""
FRONTEND_REVISION=""
BACKEND_REVISION=""
INFRASTRUCTURE_REVISION=""

# Change classification flags used to select deployment phases.
FRONTEND_CHANGED=false
BACKEND_CHANGED=false
MIGRATIONS_CHANGED=false
INFRASTRUCTURE_CHANGED=false

# Temporary migration rollback state owned by cleanup.
SNAPSHOT=""
SNAPSHOT_TMP=""
ROLLBACK_NEEDED=false

# Validate CLI tokens before acquiring any deployment resources.
# Example: parse_arguments --help
parse_arguments() {
  local argument
  for argument in "$@"; do
    case "$argument" in
      -h|--help)
        usage
        exit 0
        ;;
      *)
        printf "ERROR: Unknown deploy argument '%s'\n" "$argument" >&2
        usage >&2
        exit 2
        ;;
    esac
  done
}

# Print deployment usage without contacting Docker, Git remotes, or the database.
# Example: bash scripts/deploy/main.sh --help
usage() {
  cat <<'USAGE'
Usage: bash scripts/deploy/main.sh

Deploy the latest main revision using recorded component revisions.
  -h, --help Show this help without acquiring deployment resources.
USAGE
}

# Acquire the deployment lock once, register cleanup traps, and attach private logging.
# Example: initialize_process # uses LOCKFILE, LOGFILE, and DEPLOY_LOCK_HELD
initialize_process() {
  local initialize_logging=false

  if [ "${DEPLOY_LOCK_HELD:-false}" != true ]; then
    exec 9>"$LOCKFILE"
    if ! flock -n 9; then
      echo "ERROR: Another deploy is already running (lock: $LOCKFILE)" >&2
      exit 1
    fi
    export DEPLOY_LOCK_HELD=true
    initialize_logging=true
  fi

  trap cleanup EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM

  if [ "$initialize_logging" = true ]; then
    # Keep the log owner-only without a process-wide umask, which would also restrict
    # files written by repository synchronization and copied into service images.
    (umask 077 && mkdir -p "$(dirname "$LOGFILE")" && touch "$LOGFILE")
    chmod 600 "$LOGFILE"
    exec > >(tee -a "$LOGFILE") 2>&1
  fi

  echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] Deploy started"
}

# Preserve exit status, attempt armed database rollback, and remove temporary snapshots.
# Example: cleanup # invoked by the deployment EXIT trap
cleanup() {
  local exit_code=$?
  trap - EXIT INT TERM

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

    if gunzip -c "$SNAPSHOT" | docker exec -i "$DB_CONTAINER" psql -X --set=ON_ERROR_STOP=1 -U "$DB_USER" -d "$DB_NAME"; then
      echo "Database restored."
    else
      echo "ERROR: Restore failed — manual intervention required" >&2
    fi
  fi

  # Keep the flock target inode intact so the OS releases the lock on process exit.
  rm -f "$SNAPSHOT" "$SNAPSHOT_TMP"
  exit "$exit_code"
}
