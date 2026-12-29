#!/usr/bin/env bash
# Container-side shell and Node snippets intentionally defer environment expansion.
# shellcheck disable=SC2016

# IMPORT SERVER DATA — replace the local database with a production snapshot.
# Flow: parse options → check the local target → download or open the snapshot → restore into staging → migrate
# & replace logins → switch databases → verify health → drop the previous one.
# EXIT cleanup owns rollback.

set -euo pipefail

repo="$(cd "$(dirname "$0")/../.." && pwd -P)"
compose=(docker compose --project-directory "$repo" -f "$repo/docker-compose.dev.yml")

import_host=''
import_snapshot=''
import_mode=''
import_lock=''
import_download=''

# Database names: the live local one, the staging copy, and the previous one kept for rollback.
import_target=''
import_stage=''
import_backup=''

# How far the switch got, so cleanup knows what to undo.
import_backend_stopped=false
import_old_renamed=false
import_activated=false

# Prepare the snapshot in a staging database, then switch the local backend to it.
# Example: main "$@"
main() {
  parse_args "$@"
  # A remote Docker context could point the database switch at a server.
  [[ "$(docker context inspect --format '{{.Endpoints.docker.Host}}')" == unix://* ]] \
    || fail 'A local Docker context is required'

  acquire_import_lock

  validate_local_environment
  if [ -n "$import_host" ]; then
    download_snapshot
  fi
  verify_snapshot

  restore_staging
  prepare_staging

  if [ "$import_mode" = --validate ]; then
    printf 'Validation complete. Current local database and backend were not replaced. Temporary import database will be removed.\n'
    return
  fi

  switch_local_database
  restart_and_verify_backend \
    || fail 'New backend failed its health check; rolling back to the previous database'

  # The import has succeeded, so a failure from here on must not trigger a rollback.
  import_old_renamed=false
  import_backend_stopped=false
  drop_database "$import_backup"

  printf 'Local refresh complete.\n'
  printf 'Local login uses ADMIN_EMAIL and ADMIN_PASSWORD from your local .env.\n'
}

# Parse and validate CLI arguments before acquiring locks or touching local Docker.
# Example: parse_args "$@"
parse_args() {
  while [ "$#" -gt 0 ]; do
    case "$1" in
      --host)
        import_host="${2:-}"
        shift 2 || break
        ;;
      --snapshot)
        import_snapshot="${2:-}"
        shift 2 || break
        ;;
      --validate|--apply)
        [ -z "$import_mode" ] || fail 'Choose exactly one of --validate or --apply (see --help)' 2
        import_mode="$1"
        shift
        ;;
      -h|--help)
        usage
        exit 0
        ;;
      *)
        fail "Unknown option: $1 (see --help)" 2
        ;;
    esac
  done

  if [ -n "$import_host" ] && [ -n "$import_snapshot" ]; then
    fail 'Choose only one of --host or --snapshot (see --help)' 2
  fi
  [ -n "$import_host$import_snapshot" ] || fail '--host or --snapshot is required (see --help)' 2
  [ -n "$import_mode" ] || fail 'Choose --validate or --apply explicitly (see --help)' 2
  [ -n "$import_host" ] || [ -r "$import_snapshot/database.dump" ] \
    || fail "Snapshot folder has no readable database.dump: $import_snapshot"
}

# Print the snapshot source and import modes before allocating resources.
# Example: bash scripts/dev/import-server-data.sh --help
usage() {
  cat <<'USAGE'
Usage: bash scripts/dev/import-server-data.sh (--host SSH_TARGET | --snapshot FOLDER) (--validate | --apply)
       bash scripts/dev/import-server-data.sh -h | --help

Prepares a new local database from production or from a snapshot you kept.
  --host SSH_TARGET   Download a new snapshot first, and delete it when the import ends.
  --snapshot FOLDER   Folder containing database.dump, a PostgreSQL custom archive.
                      If it also has SHA256SUMS, the checksum is verified.
  --validate          Validate the complete import without replacing the current database.
  --apply             Switch the local backend to the prepared database, then delete the old one.
                      If the switch fails, the old database is restored.
  -h, --help          Show this help before starting the operation.

Requires local Docker (running db service) and a local .env with ADMIN_EMAIL, ADMIN_PASSWORD,
ADMIN_FIRST_NAME, and ADMIN_LAST_NAME.
A --snapshot folder is never changed or deleted. Real names and notes are retained; uploads are not copied.
USAGE
}

# Take a lock for this checkout and register EXIT cleanup before changing local state.
# Example: acquire_import_lock
acquire_import_lock() {
  local lock
  lock="${TMPDIR:-/tmp}/my-webapp-refresh-$(printf '%s' "$repo" | cksum | cut -d ' ' -f 1).lock"
  mkdir "$lock" 2>/dev/null \
    || fail "Another import holds $lock; remove a stale lock only after checking no import is running"
  import_lock="$lock"

  trap cleanup EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM
}

# Check the local database target and the admin settings the backend needs to start.
# Example: validate_local_environment
validate_local_environment() {
  import_target="$("${compose[@]}" exec -T db sh -c 'printf "%s" "$POSTGRES_DB"')"
  [[ "$import_target" =~ ^[a-zA-Z_][a-zA-Z0-9_]{0,62}$ ]] \
    || fail 'The local database name must be a simple PostgreSQL identifier'

  case "$import_target" in
    postgres|template0|template1|local_snapshot_*)
      fail 'Refusing to replace a system or snapshot database'
      ;;
  esac

  "${compose[@]}" run -T --rm --no-deps backend node -e '
const url = new URL(process.env.DATABASE_URL || "");
if (url.hostname !== "db" || decodeURIComponent(url.pathname.slice(1)) !== process.argv[1]) {
  throw new Error("Backend must target the local db service and configured database");
}
for (const name of ["ADMIN_EMAIL", "ADMIN_PASSWORD", "ADMIN_FIRST_NAME", "ADMIN_LAST_NAME"]) {
  if (!process.env[name]?.trim()) throw new Error(`${name} must be configured locally`);
}
' "$import_target" >/dev/null
}

# Download a disposable snapshot; cleanup removes it.
# Example: download_snapshot # sets import_download and import_snapshot
download_snapshot() {
  import_download="$(mktemp -d "${TMPDIR:-/tmp}/my-webapp-snapshot.XXXXXX")"
  bash "$repo/scripts/dev/download-server-data.sh" --host "$import_host" --destination "$import_download"

  local downloaded=("$import_download"/production-*)
  import_snapshot="${downloaded[0]}"
}

# Check the snapshot against its checksum, when present, and read the archive's catalog.
# Example: verify_snapshot
verify_snapshot() {
  if [ -f "$import_snapshot/SHA256SUMS" ]; then
    (cd "$import_snapshot" && shasum -a 256 -c SHA256SUMS)
  fi

  "${compose[@]}" exec -T db pg_restore --list < "$import_snapshot/database.dump" >/dev/null
}

# Restore the snapshot into a new staging database.
# Example: restore_staging # sets import_stage and import_backup
restore_staging() {
  local suffix
  suffix="$(date -u '+%Y%m%d%H%M%S')_$$_${RANDOM}"
  import_stage="local_snapshot_$suffix"
  import_backup="local_snapshot_backup_$suffix"

  printf 'Restoring into temporary local database %s...\n' "$import_stage"
  psql_admin -v database_name="$import_stage" <<'SQL'
SELECT format('CREATE DATABASE %I TEMPLATE template0', :'database_name') \gexec
SQL

  "${compose[@]}" exec -T db sh -c \
    'exec pg_restore --exit-on-error --no-owner --no-acl --username="$POSTGRES_USER" --dbname="$1"' \
    sh "$import_stage" < "$import_snapshot/database.dump"
}

# Migrate staging, disable every copied login, then enable the local administrator.
# Example: prepare_staging
prepare_staging() {
  printf 'Applying strict migrations...\n'
  run_on_staging db:migrate

  printf 'Replacing copied logins with the local administrator...\n'
  psql_admin -v database_name="$import_stage" >/dev/null <<'SQL'
\connect :"database_name"
-- Audit triggers reject writes from sessions that are not tagged.
SET app.audit_writes = 'on';

TRUNCATE user_sessions, user_auth_codes, user_password_reset_tokens, user_trusted_devices;

UPDATE user_credentials
SET password_hash = '!local-snapshot-disabled',
  failed_login_attempts = 0,
  locked_until = NULL,
  last_login = NULL;
SQL
  run_on_staging seed:admin -- --reset-existing
}

# Run a backend npm script against the staging database.
# Example: run_on_staging db:migrate
run_on_staging() {
  "${compose[@]}" run -T --rm --no-deps backend sh -c '
    export DATABASE_URL="${DATABASE_URL%/*}/$1"
    shift
    exec npm run "$@"
  ' sh "$import_stage" "$@"
}

# Stop the local backend and swap staging into place while keeping the previous database for rollback.
# Example: switch_local_database
switch_local_database() {
  printf 'Switching the local backend to the prepared database...\n'
  "${compose[@]}" stop backend
  import_backend_stopped=true

  set_connections "$import_target" false >/dev/null
  rename_database "$import_target" "$import_backup" >/dev/null
  import_old_renamed=true

  rename_database "$import_stage" "$import_target" >/dev/null
  import_activated=true
}

# Recreate the local backend and wait up to 30 checks for a healthy, outbound-disabled response.
# Example: restart_and_verify_backend
restart_and_verify_backend() {
  "${compose[@]}" up -d --no-deps --force-recreate backend || return 1

  local attempt
  for ((attempt = 1; attempt <= 30; attempt++)); do
    if "${compose[@]}" exec -T backend node -e '
if (process.env.DISABLE_OUTBOUND !== "true") process.exit(1);
fetch("http://127.0.0.1:5001/health", { signal: AbortSignal.timeout(5000) })
  .then(response => process.exit(response.ok ? 0 : 1))
  .catch(() => process.exit(1));
' >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done

  printf 'ERROR: Backend did not become healthy after 30 attempts; inspect its container logs.\n' >&2
  return 1
}

# Preserve the exit status, undo a failed switch, and remove the staging database, download, and lock.
# Example: cleanup # invoked by the EXIT trap
cleanup() {
  local result=$?
  trap - EXIT INT TERM

  if [ "$result" -ne 0 ] && [ "$import_old_renamed" = true ]; then
    if ! rollback_database; then
      "${compose[@]}" stop backend >/dev/null 2>&1 || true
      printf 'Automatic rollback did not complete. Backend is stopped; preserve databases %s, %s, and %s for manual recovery.\n' \
        "$import_target" "$import_stage" "$import_backup" >&2
      # Forget the staging name so the removal below leaves that database in place.
      import_stage=''
    fi
  elif [ "$result" -ne 0 ] && [ "$import_backend_stopped" = true ]; then
    set_connections "$import_target" true >/dev/null 2>&1 || true
    restart_and_verify_backend || printf 'The original database is unchanged, but the backend could not restart.\n' >&2
  fi

  # Once activated, staging is the live database under its new name.
  if [ -n "$import_stage" ] && [ "$import_activated" = false ]; then
    drop_database "$import_stage"
  fi

  if [ -n "$import_download" ]; then
    rm -rf "$import_download"
  fi
  rm -rf "$import_lock"
  exit "$result"
}

# Reverse a failed switch and restart the original database; stops at the first failed step.
# Example: rollback_database
rollback_database() {
  printf 'Restoring the previous local database name...\n' >&2
  "${compose[@]}" stop backend >/dev/null 2>&1 || return 1

  if [ "$import_activated" = true ]; then
    set_connections "$import_target" false >/dev/null || return 1
    rename_database "$import_target" "$import_stage" >/dev/null || return 1
    import_activated=false
  fi

  rename_database "$import_backup" "$import_target" >/dev/null || return 1
  set_connections "$import_target" true >/dev/null || return 1

  restart_and_verify_backend
}

# Run psql against the local administration database, stopping on SQL errors.
# Example: psql_admin -v database_name="$import_stage" # SQL arrives on stdin
psql_admin() {
  "${compose[@]}" exec -T db sh -c \
    'exec psql -X --set=ON_ERROR_STOP=1 --username="$POSTGRES_USER" --dbname=postgres "$@"' sh "$@"
}

# Delete a database this import created or replaced, warning if it could not be removed.
# Example: drop_database "$import_stage"
drop_database() {
  "${compose[@]}" exec -T db sh -c 'exec dropdb --if-exists --force --username="$POSTGRES_USER" "$1"' sh "$1" >/dev/null 2>&1 \
    || printf 'Could not remove database %s.\n' "$1" >&2
}

# Rename local databases through parameterized psql identifier variables.
# Example: rename_database "$import_stage" "$import_target"
rename_database() {
  psql_admin -v old_name="$1" -v new_name="$2" <<'SQL'
SELECT format('ALTER DATABASE %I RENAME TO %I', :'old_name', :'new_name') \gexec
SQL
}

# Set database connection access and terminate sessions before a name switch.
# Example: set_connections "$import_target" false
set_connections() {
  psql_admin -v database_name="$1" -v allowed="$2" <<'SQL'
SELECT format('ALTER DATABASE %I ALLOW_CONNECTIONS %s', :'database_name', :'allowed') \gexec

SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE datname = :'database_name'
  AND pid <> pg_backend_pid();
SQL
}

# Print an error and exit; usage errors pass status 2.
# Example: fail '--snapshot is required (see --help)' 2
fail() {
  printf 'ERROR: %s\n' "$1" >&2
  exit "${2:-1}"
}

main "$@"
