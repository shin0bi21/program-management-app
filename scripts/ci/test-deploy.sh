#!/usr/bin/env bash
# Verify deployment planning, backend readiness, preview isolation, CLI handling, and signal cleanup.
# Uses disposable Git checkouts and stubbed tools so no live Docker services or remotes are touched.
# Flow: setup fixture → source deploy script → run scenario tests → clean up temp workspace.

set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DEPLOY_SCRIPT="$PROJECT_ROOT/scripts/deploy/main.sh"

# Prepare disposable fixtures and run every deployment safety check in order.
# Example: main
main() {
  TEST_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/myapp-deployment-test.XXXXXX")"
  trap 'rm -rf -- "$TEST_ROOT"' EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM

  TEST_REPO="$TEST_ROOT/checkout"

  setup_fixture_repo

  export DEPLOY_REPO_ROOT="$TEST_REPO"
  # Computed path keeps the test runnable from any working directory.
  # shellcheck disable=SC1090
  source "$DEPLOY_SCRIPT"

  test_deploy_exports
  test_repository_bootstrap
  test_change_classification
  test_service_orchestration
  test_backend_readiness

  setup_preview_fixture
  test_preview_isolation
  test_cli_arguments_and_help
  test_signal_cleanup

  echo "Deployment classification, readiness, preview, help, and interruption tests passed!"
}

# Create a disposable Git checkout with baseline frontend, backend, migration, and infra files.
# Example: setup_fixture_repo
setup_fixture_repo() {
  mkdir -p "$TEST_REPO"
  git -C "$TEST_REPO" init -q
  git -C "$TEST_REPO" config user.name "Deploy Test"
  git -C "$TEST_REPO" config user.email "deploy-test@example.invalid"

  write_test_file frontend/src/app.tsx "export default null;"
  write_test_file backend/src/index.ts "export {};"
  write_test_file backend/db/migrations/001_init.sql "SELECT 1;"
  write_test_file docker-compose.prod.yml "services: {}"
  write_test_file README.md "baseline"

  BASE_REVISION="$(commit_test_state baseline)"
}

# Verify that sourcing the deploy entrypoint exposes every required lifecycle function.
# Example: test_deploy_exports
test_deploy_exports() {
  local required_function
  for required_function in \
    parse_arguments \
    initialize_process \
    synchronize_repository \
    load_environment \
    load_revision_state \
    classify_changes \
    print_deployment_summary \
    preview_deployment \
    deploy_backend \
    deploy_frontend \
    deploy_infrastructure \
    cleanup; do
    declare -F "$required_function" > /dev/null \
      || fail "deploy component did not define $required_function"
  done
}

# Verify repository bootstrap re-executes without injecting extra deploy arguments.
# Example: test_repository_bootstrap
test_repository_bootstrap() {
  local recorded_args="$TEST_ROOT/reexecuted-arguments"

  (
    # ShellCheck cannot see overrides invoked by sourced deploy functions.
    # shellcheck disable=SC2317,SC2329
    git() {
      case "$*" in
        "status --porcelain") return ;;
        "fetch origin main") return ;;
        "rev-parse HEAD") echo old-revision ;;
        "rev-parse origin/main") echo new-revision ;;
        "reset --hard new-revision") return ;;
        "log -1 --oneline new-revision") echo new-revision ;;
        *) echo "Unexpected git invocation: $*" >&2; return 1 ;;
      esac
    }

    # shellcheck disable=SC2317,SC2329
    reexecute_deploy() {
      printf '%s\n' "$#" > "$recorded_args"
    }

    # shellcheck disable=SC2034
    DEPLOY_BOOTSTRAPPED=false
    synchronize_repository
  )

  assert_equals "0" "$(tr -d '\n' < "$recorded_args")" "repository bootstrap did not preserve deploy arguments"
}

# Verify component change classification across frontend, backend, contract, migration, infra, and doc commits.
# Example: test_change_classification
test_change_classification() {
  local frontend_sha backend_sha contracts_sha shared_contract_sha migration_sha baseline_sha infra_sha

  write_test_file frontend/src/app.tsx "export default 'frontend';"
  frontend_sha="$(commit_test_state frontend)"
  assert_plan frontend-only "$frontend_sha" "$BASE_REVISION" true false false false

  write_test_file backend/src/index.ts "export const api = true;"
  backend_sha="$(commit_test_state backend)"
  assert_plan backend-only "$backend_sha" "$frontend_sha" false true false false

  write_test_file backend/src/features/staff/tasks/common/contracts/task.schemas.ts "export const contract = true;"
  contracts_sha="$(commit_test_state contracts)"
  assert_plan contracts "$contracts_sha" "$backend_sha" true true false false

  write_test_file backend/src/common/contracts/validation/queryParams.ts "export const sharedContract = true;"
  shared_contract_sha="$(commit_test_state shared-contract)"
  assert_plan shared-contract "$shared_contract_sha" "$contracts_sha" true true false false

  write_test_file backend/db/migrations/002_change.sql "SELECT 2;"
  migration_sha="$(commit_test_state migration)"
  assert_plan migration "$migration_sha" "$shared_contract_sha" false true true false

  write_test_file backend/db/schema/init.sql "CREATE TABLE example (id integer);"
  write_test_file backend/db/data/migrations/003_seed.sql "INSERT INTO example VALUES (1);"
  baseline_sha="$(commit_test_state baseline-layout)"
  assert_plan baseline-layout "$baseline_sha" "$migration_sha" false true true false

  write_test_file docker-compose.prod.yml "services: { nginx: {} }"
  infra_sha="$(commit_test_state infrastructure)"
  assert_plan infrastructure "$infra_sha" "$baseline_sha" true true true true

  write_test_file README.md "documentation only"
  DOCUMENTATION_REVISION_SHA="$(commit_test_state documentation)"
  assert_plan documentation-only "$DOCUMENTATION_REVISION_SHA" "$infra_sha" false false false false
}

# Verify backend and infrastructure deployment orchestration without invoking Docker.
# Example: test_service_orchestration
test_service_orchestration() {
  (
    local steps=()

    # shellcheck disable=SC2317,SC2329
    require_database() { steps+=(database); }
    # shellcheck disable=SC2317,SC2329
    run_migration_status() { steps+=(status); }
    # shellcheck disable=SC2317,SC2329
    run_migration_flow() { steps+=(migrate); }
    # shellcheck disable=SC2317,SC2329
    build_backend_image() { steps+=(build-backend); }
    # shellcheck disable=SC2317,SC2329
    build_frontend_image() { steps+=(build-frontend); }
    # shellcheck disable=SC2317,SC2329
    restart_backend() { steps+=(backend); }
    # shellcheck disable=SC2317,SC2329
    restart_frontend() { steps+=(frontend); }
    # shellcheck disable=SC2317,SC2329
    docker() { fail "unexpected Docker call: $*"; }

    MIGRATIONS_CHANGED=false
    deploy_backend > /dev/null
    assert_equals "database status backend" "${steps[*]}" "backend deployment steps"

    steps=()
    MIGRATIONS_CHANGED=true
    deploy_backend > /dev/null
    assert_equals "database migrate backend" "${steps[*]}" "backend migration deployment steps"

    steps=()
    deploy_infrastructure > /dev/null
    assert_equals "build-backend build-frontend migrate backend frontend" "${steps[*]}" "infrastructure deployment steps"
  )
}

# Verify backend restart retries health polling when Docker initially reports unhealthy.
# Example: test_backend_readiness
test_backend_readiness() (
  export HEALTH_RETRY_MARKER="$TEST_ROOT/health-retry"

  # Simulate replacement that flips from unhealthy to healthy after one sleep retry.
  # shellcheck disable=SC2317,SC2329
  docker() {
    case "$*" in
      'compose ps -q backend') printf '%s\n' new-backend ;;
      'compose up -d --no-deps --force-recreate backend') return ;;
      "inspect --format={{.State.Health.Status}} new-backend")
        if [ -e "$HEALTH_RETRY_MARKER" ]; then
          printf '%s\n' healthy
        else
          printf '%s\n' unhealthy
        fi
        ;;
      *) fail "unexpected Docker call: $*" ;;
    esac
  }

  # shellcheck disable=SC2034,SC2317,SC2329
  wait_for_replacement() { REPLACED_CONTAINER_ID=new-backend; }
  # shellcheck disable=SC2317,SC2329
  timeout() { shift; "$@"; }
  # shellcheck disable=SC2317,SC2329
  sleep() {
    [ ! -e "$HEALTH_RETRY_MARKER" ] || exit 1
    touch "$HEALTH_RETRY_MARKER"
  }
  export -f docker sleep

  restart_backend > /dev/null
  [ -e "$HEALTH_RETRY_MARKER" ] || fail "unhealthy backend was accepted"
)

# Attach a disposable remote commit plus tripwires to verify preview never mutates state or runs tools.
# Example: setup_preview_fixture
setup_preview_fixture() {
  git -C "$TEST_REPO" branch -M main

  git clone --quiet "$TEST_REPO" "$TEST_ROOT/remote"
  git -C "$TEST_ROOT/remote" config user.name "Deploy Test"
  git -C "$TEST_ROOT/remote" config user.email "deploy-test@example.invalid"
  printf '%s\n' "export default 'remote change';" > "$TEST_ROOT/remote/frontend/src/app.tsx"
  git -C "$TEST_ROOT/remote" commit -qam 'remote frontend change'
  PREVIEW_TARGET="$(git -C "$TEST_ROOT/remote" rev-parse HEAD)"

  git -C "$TEST_REPO" remote add origin ../remote

  mkdir -p \
    "$TEST_REPO/.deploy-state" \
    "$TEST_REPO/logs" \
    "$TEST_ROOT/bin" \
    "$TEST_ROOT/temporary" \
    "$TEST_ROOT/hooks"

  # Tripwire Git hook: isolated preview fetch must never trigger repository or global hooks.
  printf '#!/usr/bin/env bash\ntouch "%s"\n' "$TEST_ROOT/hook-called" > "$TEST_ROOT/hooks/reference-transaction"
  chmod +x "$TEST_ROOT/hooks/reference-transaction"
  git config --file "$TEST_ROOT/gitconfig" core.hooksPath "$TEST_ROOT/hooks"

  local component
  for component in frontend backend infrastructure; do
    printf '%s\n' "$DOCUMENTATION_REVISION_SHA" > "$TEST_REPO/.deploy-state/$component-revision"
  done

  printf '%s\n' 'existing log' > "$TEST_REPO/logs/deploy.log"
  printf '%s\n' 'existing lock' > "$TEST_ROOT/deploy.lock"
  printf '%s\n' 'exit 99 # Preview must never source this file.' > "$TEST_REPO/.env"
  printf '%s\n' 'uncommitted work' >> "$TEST_REPO/README.md"

  # Tripwire shims: preview and help must never call Docker or acquire flock.
  local tool
  for tool in docker flock; do
    printf '#!/usr/bin/env bash\necho "FAIL: preview invoked %s" >&2\nexit 98\n' "$tool" > "$TEST_ROOT/bin/$tool"
    chmod +x "$TEST_ROOT/bin/$tool"
  done
}

# Verify --preview classifies remote commits cleanly, handles missing state, and enforces transport policy.
# Example: test_preview_isolation
test_preview_isolation() {
  local output="$TEST_ROOT/output"

  # 1. With recorded revisions, preview should classify only the remote frontend commit.
  snapshot_checkout > "$TEST_ROOT/before"
  run_preview > "$output"
  assert_output_contains "Target:         $PREVIEW_TARGET" "$output" "preview target sha"
  assert_output_contains 'Frontend:       true' "$output" "preview frontend flag"
  assert_output_contains 'Backend:        false' "$output" "preview backend flag"
  assert_output_contains 'Migrations:     false' "$output" "preview migrations flag"
  assert_output_contains 'Infrastructure: false' "$output" "preview infrastructure flag"
  assert_output_contains 'local edits are excluded' "$output" "preview local edits note"
  assert_preview_unchanged

  # 2. Without revision markers, preview should plan a full deploy without creating .deploy-state.
  mv "$TEST_REPO/.deploy-state" "$TEST_ROOT/saved-state"
  snapshot_checkout > "$TEST_ROOT/before"
  run_preview > "$output"
  assert_output_contains 'Infrastructure: true' "$output" "no-state preview infrastructure flag"
  assert_preview_unchanged

  # 3. Repository-local Git transport policy must apply to the isolated preview fetch too.
  git -C "$TEST_REPO" config protocol.file.allow never
  snapshot_checkout > "$TEST_ROOT/before"
  if run_preview > "$output" 2>&1; then
    fail "preview ignored the repository transport policy"
  fi
  assert_output_contains "transport 'file' not allowed" "$output" "preview transport policy message"
  assert_preview_unchanged
}

# Verify retired flags fail fast and --help exits before logging, locking, fetching, or reading .env.
# Example: test_cli_arguments_and_help
test_cli_arguments_and_help() {
  local output="$TEST_ROOT/output"

  snapshot_checkout > "$TEST_ROOT/before"
  if bash "$DEPLOY_SCRIPT" --plan > "$output" 2>&1; then
    fail "retired --plan argument is still accepted"
  fi
  assert_output_contains "Unknown deploy argument '--plan'" "$output" "retired --plan error"
  assert_preview_unchanged

  snapshot_checkout > "$TEST_ROOT/before"
  DEPLOY_REPO_ROOT="$TEST_REPO" \
    DEPLOY_LOCKFILE="$TEST_ROOT/deploy.lock" \
    PATH="$TEST_ROOT/bin:$PATH" \
    bash "$DEPLOY_SCRIPT" --help > "$output"
  assert_output_contains '^Usage:' "$output" "help usage header"
  assert_output_contains '--preview' "$output" "help preview flag"
  assert_preview_unchanged
}

# Verify INT and TERM interruptions invoke EXIT cleanup with their standard failing signal exit codes.
# Example: test_signal_cleanup
test_signal_cleanup() {
  local signal_name expected_status signal_status

  for signal_name in INT TERM; do
    case "$signal_name" in
      INT) expected_status=130 ;;
      TERM) expected_status=143 ;;
    esac

    signal_status=0
    DEPLOY_REPO_ROOT="$TEST_REPO" bash -c '
      source "$1"
      DEPLOY_LOCK_HELD=true
      # Preserve the output path when cleanup runs without positional arguments.
      cleanup_output="$2"
      cleanup() {
        local status=$?
        trap - EXIT INT TERM
        printf "%s\n" "$status" > "$cleanup_output"
        exit "$status"
      }
      initialize_process > /dev/null
      kill -s "$3" "$$"
    ' sh "$DEPLOY_SCRIPT" "$TEST_ROOT/signal-status" "$signal_name" || signal_status=$?

    assert_equals "$expected_status" "$signal_status" "$signal_name exit status"
    assert_equals "$expected_status" "$(cat "$TEST_ROOT/signal-status")" "$signal_name cleanup status"
  done
}

# Write one fixture file in the disposable checkout, creating parent directories as needed.
# Example: write_test_file README.md "fixture"
write_test_file() {
  local path="$1"
  local content="$2"

  mkdir -p "$(dirname "$TEST_REPO/$path")"
  printf '%s\n' "$content" > "$TEST_REPO/$path"
}

# Commit the current fixture checkout state and print the resulting commit SHA.
# Example: commit_test_state baseline
commit_test_state() {
  local message="$1"

  git -C "$TEST_REPO" add .
  git -C "$TEST_REPO" commit -q -m "$message"
  git -C "$TEST_REPO" rev-parse HEAD
}

# Run classify_changes from a shared baseline revision to target and assert all four component flags.
# Example: assert_plan docs "$target" "$base" false false false false
assert_plan() {
  local label="$1"
  local target="$2"
  local baseline="$3"
  local expected_frontend="$4"
  local expected_backend="$5"
  local expected_migrations="$6"
  local expected_infrastructure="$7"

  # Globals read by classify_changes in sourced scripts/deploy/05-classify-changes.sh.
  # shellcheck disable=SC2034
  TARGET_SHA="$target"
  # shellcheck disable=SC2034
  FRONTEND_REVISION="$baseline"
  # shellcheck disable=SC2034
  BACKEND_REVISION="$baseline"
  # shellcheck disable=SC2034
  INFRASTRUCTURE_REVISION="$baseline"
  FRONTEND_CHANGED=false
  BACKEND_CHANGED=false
  MIGRATIONS_CHANGED=false
  INFRASTRUCTURE_CHANGED=false

  classify_changes

  assert_equals "$expected_frontend" "$FRONTEND_CHANGED" "$label frontend"
  assert_equals "$expected_backend" "$BACKEND_CHANGED" "$label backend"
  assert_equals "$expected_migrations" "$MIGRATIONS_CHANGED" "$label migrations"
  assert_equals "$expected_infrastructure" "$INFRASTRUCTURE_CHANGED" "$label infrastructure"
}

# Run scripts/deploy/main.sh --preview against the disposable checkout with deployment tools blocked.
# Example: run_preview > "$TEST_ROOT/output"
run_preview() {
  DEPLOY_REPO_ROOT="$TEST_REPO" \
    DEPLOY_LOCKFILE="$TEST_ROOT/deploy.lock" \
    GIT_CONFIG_GLOBAL="$TEST_ROOT/gitconfig" \
    TMPDIR="$TEST_ROOT/temporary" \
    PATH="$TEST_ROOT/bin:$PATH" \
    bash "$DEPLOY_SCRIPT" --preview
}

# Print sorted checksums for every file in the disposable checkout to detect unintended writes.
# Example: snapshot_checkout > "$TEST_ROOT/before"
snapshot_checkout() {
  (
    cd "$TEST_REPO" || exit
    while IFS= read -r file; do
      cksum "$file"
    done < <(find . -type f -print | LC_ALL=C sort)
  )
}

# Assert that preview or help left the checkout, lockfile, Git hooks, and temp directory untouched.
# Example: assert_preview_unchanged
assert_preview_unchanged() {
  snapshot_checkout > "$TEST_ROOT/after"
  cmp "$TEST_ROOT/before" "$TEST_ROOT/after" || fail "preview changed checkout or deployment state"
  assert_equals 'existing lock' "$(cat "$TEST_ROOT/deploy.lock")" "preview changed deploy lock"
  [ ! -e "$TEST_ROOT/hook-called" ] || fail "preview ran a Git hook"
  [ -z "$(ls -A "$TEST_ROOT/temporary")" ] || fail "preview left temporary files"
}

# Assert two strings match or fail with expected/actual details.
# Example: assert_equals "true" "$FRONTEND_CHANGED" "frontend flag"
assert_equals() {
  local expected="$1"
  local actual="$2"
  local label="$3"

  [ "$actual" = "$expected" ] || fail "$label (expected '$expected', got '$actual')"
}

# Assert a regex pattern appears in a captured output file.
# Example: assert_output_contains '^Usage:' "$output" "help usage header"
assert_output_contains() {
  local pattern="$1"
  local file="$2"
  local label="$3"

  grep -q -- "$pattern" "$file" || fail "$label (missing pattern: $pattern)"
}

# Print a standardized failure message to stderr and exit nonzero.
# Example: fail "unexpected Docker call"
fail() {
  echo "FAIL: $1" >&2
  exit 1
}

main
