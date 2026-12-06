#!/usr/bin/env bash
# RESET MIGRATIONS — coordinate service downtime around the backend migration-reset worker.
# The backend worker owns PostgreSQL, snapshots, validation, and file changes.
# This wrapper owns Docker execution and the provisional health gate before publication.
# Flow: parse options → acquire lock → prepare → verify health → commit → clean up & restart.

set -euo pipefail
# Keep private recovery directories and database dumps owner-only (0600/0700).
umask 077

script_directory="$(cd "$(dirname "$0")" && pwd -P)"
# shellcheck source=scripts/dev/helpers/common.sh
source "$script_directory/helpers/common.sh"

environment=''
apply=false
reuse=false

repo=''
lock=''
caller_identity=''
work=''
probe_image=''
provisional_backend=''
paused=false
committed=false

# Validate the target, prepare and health-check its replacement, then commit it.
# Example: main "$@"
main() {
  parse_args "$@"
  require_local_docker
  acquire_reset_lock

  pin_probe_image
  work="$(mktemp -d "${TMPDIR:-/tmp}/reset-migrations.XXXXXX")"
  printf 'Private recovery directory: %s\n' "$work"

  # 1. Prepare the replacement during downtime, then verify it read-only through a disposable backend.
  stop_backend
  paused=true
  run_phase prepare
  verify_provisional_health

  # 2. Commit only after provisional health succeeds, then clean up disposable databases.
  stop_backend
  paused=true
  run_phase commit
  committed=true
  run_phase cleanup

  # 3. Verify the writable replacement before reporting completion.
  start_backend
  paused=false
  wait_for_backend_health "${compose[@]}" exec -T backend
  printf 'Migration reset complete. Recovery files and the previous database are retained.\n'
}

# Parse and validate target environment and explicit --apply mode.
# Example: parse_args "$@"
parse_args() {
  while [ "$#" -gt 0 ]; do
    case "$1" in
      --environment)
        require_option_value "$1" "$#" "${2:-}"
        environment="$2"
        shift 2
        ;;
      --apply)
        apply=true
        shift
        ;;
      --reuse-baseline)
        reuse=true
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

  [ "$apply" = true ] || usage_error '--apply is required'
  case "$environment" in
    local) compose_file='docker-compose.yml' ;;
    production) compose_file='docker-compose.prod.yml' ;;
    *) usage_error 'Environment must be local or production' ;;
  esac
}

# Print explicit target and baseline-reuse modes before maintenance resources are acquired.
# Example: bash scripts/dev/reset-migrations.sh --help
usage() {
  cat <<'USAGE'
Usage: bash scripts/dev/reset-migrations.sh --environment local [--reuse-baseline] --apply
       bash scripts/dev/reset-migrations.sh --environment production --reuse-baseline --apply
       bash scripts/dev/reset-migrations.sh -h | --help

Rebuild the selected database and baseline through the backend reset-migrations worker.
  --environment local|production  Required target; selects that target's Compose stack.
  --apply                         Required acknowledgement of database replacement.
  --reuse-baseline                Use reviewed baseline files instead of generating them.
  -h, --help                      Show this help before acquiring maintenance resources.

Requires local Docker, backend/db/baseline.json, and a running backend service.
Recovery files and the previous database are retained for inspection.
USAGE
}

# Configure Compose, acquire the repository lock, and register EXIT rollback cleanup.
# Example: acquire_reset_lock
acquire_reset_lock() {
  repo="$(cd "$script_directory/../.." && pwd -P)"
  compose=(docker compose --project-directory "$repo" -f "$repo/$compose_file")
  # Bind-mounted recovery files must belong to the operator.
  caller_identity="$(id -u):$(id -g)"

  lock="$repo/.deploy-state/reset-migrations.lock"
  mkdir -p "$(dirname "$lock")"
  mkdir "$lock" || fail "Another migration reset holds $lock."

  trap finish EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM
}

# Require baseline.json and pin the backend service's current image under a tag owned by this run.
# Compose reads a bare image ID as a name on the containerd image store, so the probe runs a tag instead.
# Example: pin_probe_image # sets probe_image=reset-migrations-probe:<pid>
pin_probe_image() {
  [ -f "$repo/backend/db/baseline.json" ] || fail 'baseline.json is required.'

  local container image
  container="$("${compose[@]}" ps --status running --quiet backend)"
  [ -n "$container" ] || fail 'Start the backend before resetting its migrations.'

  image="$(docker inspect --type container --format '{{.Config.Image}}' "$container")"
  docker image inspect "$image" >/dev/null 2>&1 || fail "Could not resolve the backend image '$image'."

  probe_image="reset-migrations-probe:$$"
  docker tag "$image" "$probe_image"
}

# An uncommitted replacement is read-only; restore it before resuming the app.
# Once commit enables writes, recovery must preserve any newly accepted records.
# Example: finish # called by EXIT with the original status
finish() {
  local status=$?
  trap - EXIT INT TERM

  if [ "$status" -ne 0 ]; then
    if [ "$committed" = false ] && [ -n "$work" ] && [ -f "$work/state.json" ]; then
      if grep -q '"phase": "committed"' "$work/state.json"; then
        stop_backend || true
        printf 'ERROR: Commit activation failed after the irreversible boundary. Keep the backend stopped, retry commit, then run cleanup.\n' >&2
      elif stop_backend && run_phase rollback; then
        run_phase cleanup || printf 'Temporary databases need cleanup; recovery files are retained.\n' >&2
        if ! start_backend || ! wait_for_backend_health "${compose[@]}" exec -T backend; then
          printf 'ERROR: Original database restored, but backend recovery needs inspection.\n' >&2
          stop_backend || true
        fi
      else
        stop_backend || true
        printf 'ERROR: Rollback failed. Keep the backend stopped and preserve the recovery files.\n' >&2
      fi
    elif [ "$paused" = true ]; then
      if ! start_backend || ! wait_for_backend_health "${compose[@]}" exec -T backend; then
        printf 'ERROR: Backend restart failed; inspect the retained database and recovery files.\n' >&2
      fi
    fi

    if [ -n "$work" ]; then
      printf 'Recovery files retained: %s\n' "$work" >&2
    fi
  fi

  if [ -n "$probe_image" ]; then
    docker image rm "$probe_image" >/dev/null 2>&1 || true
  fi
  rm -rf "$lock"
  exit "$status"
}

# Stop the provisional probe (if any) and the regular backend container.
# Example: stop_backend
stop_backend() {
  if [ -n "$provisional_backend" ]; then
    docker rm --force "$provisional_backend" >/dev/null || return
    provisional_backend=''
  fi
  "${compose[@]}" stop backend
}

# Run one backend maintenance phase with retained recovery and migration-file mounts.
# Example: run_phase prepare
run_phase() {
  local phase="$1"
  local command=(node dist/db/scripts/reset-migrations-worker.js)
  local arguments=(--phase "$phase" --work-directory /maintenance --apply)

  if [ "$environment" = local ]; then
    command=(npm exec -- tsx db/scripts/reset-migrations-worker.ts)
  fi
  if [ "$reuse" = true ]; then
    arguments+=(--reuse-baseline)
  fi

  "${compose[@]}" run -T --rm --no-deps --user "$caller_identity" \
    -v "$work:/maintenance" \
    -v "$repo/backend/db:/maintenance-db" \
    -e MIGRATION_FILES_ROOT=/maintenance-db \
    backend "${command[@]}" "${arguments[@]}"
}

# Check the read-only replacement using the pinned backend image and no public route.
# Example: verify_provisional_health
verify_provisional_health() {
  local probe_config="$work/provisional-backend.yml"
  printf 'services:\n  backend:\n    image: "%s"\n' "$probe_image" > "$probe_config"

  local command=("${compose[@]}" -f "$probe_config" run -T --detach --no-deps --pull never backend)
  # The local service command migrates and seeds before starting the app.
  if [ "$environment" = local ]; then
    command+=(npm run dev)
  fi

  provisional_backend="$("${command[@]}")"
  wait_for_backend_health docker exec "$provisional_backend"
}

# Start the existing backend container without rebuilding or recreating it.
# Example: start_backend
start_backend() {
  "${compose[@]}" start backend
}

main "$@"
