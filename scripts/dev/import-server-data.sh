#!/usr/bin/env bash
# IMPORT SERVER DATA — prepare an isolated production copy before local cutover.
# Flow: parse options → validate local target → download/restore → migrate & scrub auth
# → switch databases & rotate local keys → verify health. EXIT cleanup owns rollback.

# shellcheck disable=SC2016
set -euo pipefail
# Keep downloaded production archives and .env backups owner-only (0600/0700).
umask 077
# Container-side shell and Node snippets intentionally defer environment expansion.

script_directory="$(cd "$(dirname "$0")" && pwd -P)"
# shellcheck source=scripts/dev/helpers/common.sh
source "$script_directory/helpers/common.sh"
# shellcheck source=scripts/dev/helpers/snapshot-server-data.sh
source "$script_directory/helpers/snapshot-server-data.sh"

refresh_host=''
refresh_identity=''
refresh_container='myapp_backend'
refresh_mode=''

refresh_repo=''
refresh_lock=''
refresh_work=''
refresh_archive=''
refresh_stage=''
refresh_backup=''
refresh_target=''
refresh_stage_created=false
refresh_old_renamed=false
refresh_activated=false
refresh_backend_stopped=false
refresh_keep_stage=false
refresh_env_changed=false

# Validate the local target, prepare the imported database, then switch and verify it.
# Example: main "$@"
main() {
  parse_args "$@"
  require_local_docker
  command -v node >/dev/null 2>&1 || fail 'node is required'

  acquire_refresh_lock
  validate_local_environment

  # Runs in this shell, not $(...), so cleanup sees the staging names and private work directory.
  download_and_verify_snapshot
  restore_and_prepare_staging "$refresh_archive"

  if [ "$refresh_mode" = --validate ]; then
    printf 'Validation complete. Current local database and backend were not replaced. Temporary import and download will be removed.\n'
    exit 0
  fi

  switch_local_database
  rotate_local_jwt_secrets

  if ! restart_and_verify_backend; then
    fail 'New backend failed its health check; rolling back to the previous database'
  fi

  printf 'Local refresh complete. Previous database retained as %s (connections disabled).\n' "$refresh_backup"
  printf 'Temporary download removed on exit. Local login uses ADMIN_EMAIL and ADMIN_PASSWORD from your local .env.\n'
}

# Parse and validate CLI arguments before acquiring locks or contacting production.
# Example: parse_args "$@"
parse_args() {
  while [ "$#" -gt 0 ]; do
    case "$1" in
      --host)
        require_option_value "$1" "$#" "${2:-}"
        refresh_host="$2"
        shift 2
        ;;
      --identity)
        require_option_value "$1" "$#" "${2:-}"
        refresh_identity="$2"
        shift 2
        ;;
      --container)
        require_option_value "$1" "$#" "${2:-}"
        refresh_container="$2"
        shift 2
        ;;
      --validate|--apply)
        [ -z "$refresh_mode" ] || usage_error 'Choose exactly one of --validate or --apply'
        refresh_mode="$1"
        shift
        ;;
      -h|--help)
        usage
        exit 0
        ;;
      *)
        usage_error "Unknown option: $1"
        ;;
    esac
  done

  [ -n "$refresh_host" ] || usage_error '--host is required'
  [ -n "$refresh_mode" ] || usage_error 'Choose --validate or --apply explicitly'
  require_ssh_target "$refresh_host"
}

# Print source and import modes before allocating resources or contacting production.
# Example: bash scripts/dev/import-server-data.sh --help
usage() {
  cat <<'USAGE'
Usage: bash scripts/dev/import-server-data.sh --host SSH_TARGET [--identity KEY_PATH] [--container NAME] (--validate | --apply)
       bash scripts/dev/import-server-data.sh -h | --help

Downloads live data into a private temporary file and prepares a new local database.
  --host SSH_TARGET   Required SSH alias or user@hostname for the production server.
  --identity PATH     Optional SSH private key path.
  --container NAME    Remote backend container name (default: myapp_backend).
  --validate          Validate the complete import without replacing the current database.
  --apply             Switch the local backend to the prepared database and retain the old one.
  -h, --help          Show this help before starting the operation.

Requires local Docker (running db service), node, ssh, and a local .env with ADMIN_EMAIL and ADMIN_PASSWORD.
No Desktop archive is created. Real names and notes are retained; uploads are not copied.
USAGE
}

# Acquire a repo-scoped lock and register EXIT cleanup before mutating local state.
# Example: acquire_refresh_lock
acquire_refresh_lock() {
  refresh_repo="$(cd "$script_directory/../.." && pwd -P)"
  compose=(docker compose --project-directory "$refresh_repo" -f "$refresh_repo/docker-compose.dev.yml")

  refresh_lock="${TMPDIR:-/tmp}/my-webapp-refresh-$(printf '%s' "$refresh_repo" | cksum | cut -d ' ' -f 1).lock"
  mkdir "$refresh_lock" 2>/dev/null \
    || fail "Another refresh holds $refresh_lock; remove a stale lock only after checking no refresh is running"

  trap cleanup EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM
  printf '%s\n' "$$" > "$refresh_lock/pid"
}

# Verify the local DB target and required local admin credentials before touching production.
# Example: validate_local_environment
validate_local_environment() {
  refresh_target="$("${compose[@]}" exec -T db sh -c 'printf "%s" "$POSTGRES_DB"')"
  [[ "$refresh_target" =~ ^[a-zA-Z_][a-zA-Z0-9_]{0,62}$ ]] \
    || fail 'The local database name must be a simple PostgreSQL identifier'

  case "$refresh_target" in
    postgres|template0|template1|local_snapshot_*)
      fail 'Refusing to replace a system or snapshot database'
      ;;
  esac

  "${compose[@]}" run -T --rm --no-deps -e NODE_ENV=development -e DISABLE_OUTBOUND=true backend node -e '
const url = new URL(process.env.DATABASE_URL || "");
if (url.hostname !== "db" || decodeURIComponent(url.pathname.slice(1)) !== process.argv[1]) {
  throw new Error("Backend must target the local db service and configured database");
}
for (const name of ["ADMIN_EMAIL", "ADMIN_PASSWORD"]) {
  if (!process.env[name]) throw new Error(`${name} must be configured locally`);
}
' "$refresh_target" >/dev/null
}

# Download the server archive into a private temp directory and verify its checksum and format.
# Sets refresh_work, refresh_stage, refresh_backup, and refresh_archive for later steps and cleanup.
# Example: download_and_verify_snapshot
download_and_verify_snapshot() {
  refresh_work="$(mktemp -d "${TMPDIR:-/tmp}/my-webapp-refresh.XXXXXX")"

  local suffix
  suffix="$(date -u '+%Y%m%d%H%M%S')_$$_${RANDOM}"
  refresh_stage="local_snapshot_$suffix"
  refresh_backup="local_snapshot_backup_$suffix"

  refresh_archive="$(snapshot_server_data "$refresh_host" "$refresh_work" "$refresh_identity" "$refresh_container")"
  verify_sha256_file "$refresh_work" "${refresh_archive##*/}.sha256" >&2
  "${compose[@]}" exec -T db pg_restore --list < "$refresh_archive" >/dev/null
}

# Restore the verified archive into a staging DB, apply migrations, and scrub copied auth.
# Example: restore_and_prepare_staging "$refresh_archive"
restore_and_prepare_staging() {
  local archive="$1"

  printf 'Restoring into temporary local database %s...\n' "$refresh_stage"
  psql_admin -v database_name="$refresh_stage" <<'SQL'
SELECT format('CREATE DATABASE %I TEMPLATE template0', :'database_name') \gexec
SQL
  refresh_stage_created=true

  "${compose[@]}" exec -T db sh -c \
    'exec pg_restore --exit-on-error --no-owner --no-acl --username="$POSTGRES_USER" --dbname="$1"' \
    sh "$refresh_stage" < "$archive"

  printf 'Applying strict migrations and preparing local authentication...\n'
  "${compose[@]}" run -T --rm --no-deps -e NODE_ENV=development -e DISABLE_OUTBOUND=true backend node -e '
const { spawnSync } = require("node:child_process");
const url = new URL(process.env.DATABASE_URL);
url.pathname = "/" + process.argv[1];
process.env.DATABASE_URL = url.toString();

for (const args of [["run", "db:migrate"], ["exec", "--", "tsx", "db/scripts/import-data.ts"]]) {
  const result = spawnSync("npm", args, { env: process.env, stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status || 1);
}
' "$refresh_stage"
}

# Stop the local backend and swap staging into place while retaining the previous DB as backup.
# Example: switch_local_database
switch_local_database() {
  if [ ! -f "$refresh_repo/.env" ] || [ -L "$refresh_repo/.env" ]; then
    fail 'A regular repository-local .env file is required'
  fi

  printf 'Switching the local backend to the prepared database...\n'
  "${compose[@]}" stop backend
  refresh_backend_stopped=true

  set_connections "$refresh_target" false >/dev/null
  rename_database "$refresh_target" "$refresh_backup" >/dev/null
  refresh_old_renamed=true

  rename_database "$refresh_stage" "$refresh_target" >/dev/null
  refresh_activated=true
}

# Back up .env and rotate local JWT signing secrets before starting the refreshed backend.
# Example: rotate_local_jwt_secrets
rotate_local_jwt_secrets() {
  cp -p "$refresh_repo/.env" "$refresh_work/local-env-backup"
  refresh_env_changed=true

  node - "$refresh_repo/.env" <<'JS'
const fs = require('node:fs');
const crypto = require('node:crypto');

const filename = process.argv[2];
const mode = fs.statSync(filename).mode & 0o777;
let text = fs.readFileSync(filename, 'utf8');

for (const name of ['JWT_SECRET', 'REFRESH_SECRET']) {
  const line = `${name}=${crypto.randomBytes(48).toString('hex')}`;
  const existing = new RegExp(`^(?:export[ \t]+)?${name}[ \t]*=.*$`, 'gm');
  text = existing.test(text) ? text.replace(existing, line) : text.replace(/\n?$/, '\n') + line + '\n';
}

const temporary = filename + `.refresh-${process.pid}`;
try {
  fs.writeFileSync(temporary, text, { mode, flag: 'wx' });
  fs.renameSync(temporary, filename);
} finally {
  if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
}
JS
}

# Recreate the local backend and require outbound isolation plus a healthy /health response.
# Example: restart_and_verify_backend
restart_and_verify_backend() {
  "${compose[@]}" up -d --no-deps --force-recreate backend
  refresh_backend_stopped=false
  wait_for_backend_health --require-outbound-disabled "${compose[@]}" exec -T backend
}

# Preserve status, restore failed cutovers, and release disposable files and the owned lock.
# Example: cleanup # invoked by the refresh EXIT trap
cleanup() {
  local result=$?
  trap - EXIT INT TERM

  if [ "$result" -ne 0 ] && [ "$refresh_env_changed" = true ]; then
    cp -p "$refresh_work/local-env-backup" "$refresh_repo/.env"
    refresh_env_changed=false
  fi

  if [ "$result" -ne 0 ] && [ "$refresh_old_renamed" = true ]; then
    if ! rollback_database; then
      refresh_keep_stage=true
      "${compose[@]}" stop backend >/dev/null 2>&1 || true
      refresh_backend_stopped=true
      printf 'Automatic rollback did not complete. Backend is stopped; preserve databases %s, %s, and %s for manual recovery.\n' \
        "$refresh_target" "$refresh_stage" "$refresh_backup" >&2
    fi
  elif [ "$result" -ne 0 ] && [ "$refresh_backend_stopped" = true ]; then
    set_connections "$refresh_target" true >/dev/null 2>&1 || true
    restart_and_verify_backend || printf 'The original database is unchanged, but the backend could not restart.\n' >&2
  fi

  if [ "$refresh_stage_created" = true ] && [ "$refresh_activated" = false ] && [ "$refresh_keep_stage" = false ]; then
    "${compose[@]}" exec -T db sh -c 'exec dropdb --if-exists --force --username="$POSTGRES_USER" "$1"' sh "$refresh_stage" >/dev/null 2>&1 \
      || printf 'Could not remove temporary database %s.\n' "$refresh_stage" >&2
  fi

  if [ -n "$refresh_work" ]; then
    rm -rf "$refresh_work"
  fi
  rm -rf "$refresh_lock"
  exit "$result"
}

# Reverse a failed cutover and restart the original database; preserve state on failure.
# Example: rollback_database
rollback_database() {
  printf 'Restoring the previous local database name...\n' >&2
  "${compose[@]}" stop backend >/dev/null 2>&1 || return 1
  refresh_backend_stopped=true

  if [ "$refresh_activated" = true ]; then
    set_connections "$refresh_target" false >/dev/null || return 1
    rename_database "$refresh_target" "$refresh_stage" >/dev/null || return 1
    refresh_activated=false
  fi

  rename_database "$refresh_backup" "$refresh_target" >/dev/null || return 1
  set_connections "$refresh_target" true >/dev/null || return 1
  refresh_old_renamed=false

  restart_and_verify_backend
}

# Run supplied psql arguments against the local administration database, stopping on SQL errors.
# Example: psql_admin -v database_name="$refresh_stage" # SQL arrives on stdin
psql_admin() {
  "${compose[@]}" exec -T db sh -c \
    'exec psql -X --set=ON_ERROR_STOP=1 --username="$POSTGRES_USER" --dbname=postgres "$@"' sh "$@"
}

# Rename local databases through parameterized psql identifier variables.
# Example: rename_database "$refresh_stage" "$refresh_target"
rename_database() {
  psql_admin -v old_name="$1" -v new_name="$2" <<'SQL'
SELECT format('ALTER DATABASE %I RENAME TO %I', :'old_name', :'new_name') \gexec
SQL
}

# Set database connection access and terminate sessions before a name switch.
# Example: set_connections "$refresh_target" false
set_connections() {
  psql_admin -v database_name="$1" -v allowed="$2" <<'SQL'
SELECT format('ALTER DATABASE %I ALLOW_CONNECTIONS %s', :'database_name', :'allowed') \gexec

SELECT pg_terminate_backend(pid) FROM pg_stat_activity
WHERE datname = :'database_name' AND pid <> pg_backend_pid();
SQL
}

main "$@"
