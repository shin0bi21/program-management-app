# shellcheck shell=bash
# Shared Docker test-environment preparation for backend test runners.
# Source from project root: source scripts/tests/backend/_docker-health.sh
# Source-time side effects: starts backend/db_test if needed, migrates db_test,
# and registers an EXIT trap that stops only containers started by this helper.

MAX_RETRIES=30
RETRY_INTERVAL=2

# Prepare test services when sourced; preserve any pre-existing development stack.
# Example: source scripts/tests/backend/_docker-health.sh
prepare_test_environment() {
  _CONTAINERS_WERE_RUNNING=false
  if docker compose ps --services --filter "status=running" 2>/dev/null | grep -q "backend"; then
    _CONTAINERS_WERE_RUNNING=true
  fi

  trap cleanup EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM

  echo "=========================================="
  echo "Starting backend test services..."
  echo "=========================================="
  docker compose up -d backend db_test

  # shellcheck disable=SC2016 # POSTGRES_* vars intentionally expand inside the container shell.
  wait_until "database" \
    docker compose exec -T db sh -c 'pg_isready -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'

  # shellcheck disable=SC2016 # POSTGRES_* vars intentionally expand inside the container shell.
  wait_until "test database" \
    docker compose exec -T db_test sh -c 'pg_isready -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'

  if ! wait_until "backend" \
    docker compose exec -T backend sh -c 'nc -z localhost 5001 2>/dev/null || (echo > /dev/tcp/localhost/5001) 2>/dev/null'; then
    echo "" >&2
    echo "Backend container logs:" >&2
    docker compose logs --tail=30 backend >&2
    exit 1
  fi

  echo ""
  echo "Migrating test database..."
  local migration_output
  local status=0
  # Capture the status directly; `if ! cmd` would leave $? as 0 inside the branch.
  migration_output="$(docker compose exec -T backend npm run db:migrate:test 2>&1)" || status=$?
  if [ "$status" -ne 0 ]; then
    echo "Test DB migration failed:" >&2
    printf '%s\n' "$migration_output" >&2
    exit "$status"
  fi
  echo "Test database migrated"
}

# Poll a readiness command within MAX_RETRIES × RETRY_INTERVAL seconds.
# Example: wait_until "database" docker compose exec -T db pg_isready
wait_until() {
  local label="$1"
  shift

  echo ""
  echo "Waiting for $label..."

  local retries=0
  until "$@" > /dev/null 2>&1; do
    retries=$((retries + 1))
    if [ "$retries" -ge "$MAX_RETRIES" ]; then
      echo "" >&2
      echo "ERROR: $label failed to become ready after $((MAX_RETRIES * RETRY_INTERVAL))s" >&2
      return 1
    fi
    printf "."
    sleep "$RETRY_INTERVAL"
  done

  echo ""
  echo "$label is ready (after ~$((retries * RETRY_INTERVAL))s)"
}

# Preserve the suite status and stop only containers started by this preparation.
# Example: cleanup # called by the caller shell's EXIT trap
cleanup() {
  local exit_code=$?
  trap - EXIT INT TERM

  if [ "$exit_code" -ne 0 ]; then
    echo "" >&2
    echo "==========================================" >&2
    echo "Tests Failed! (exit code: $exit_code)" >&2
    echo "==========================================" >&2
  fi

  if [ "$_CONTAINERS_WERE_RUNNING" = "true" ]; then
    echo ""
    echo "Dev containers left running (they were already up before tests)."
  else
    echo ""
    echo "Cleaning up containers..."
    docker compose down --remove-orphans 2>/dev/null || true
  fi

  exit "$exit_code"
}

prepare_test_environment
