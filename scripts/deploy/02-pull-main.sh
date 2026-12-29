# shellcheck shell=bash disable=SC2034
# Pull origin/main onto the server, re-execute updated tooling, and load .env.

# Require a clean checkout and pin remote main; re-execute fresh tooling when HEAD advances.
# Example: pull_main # sets TARGET_SHA or replaces this process
pull_main() {
  if [ "${DEPLOY_BOOTSTRAPPED:-false}" = true ]; then
    TARGET_SHA="${DEPLOY_TARGET_SHA:?Missing bootstrapped target revision}"
    return
  fi

  echo ""
  echo "Pulling latest code..."

  if [ -n "$(git status --porcelain)" ]; then
    echo "ERROR: Working tree has uncommitted changes. Resolve before deploying:" >&2
    git status --short
    exit 1
  fi

  local previous_sha
  previous_sha="$(git rev-parse HEAD)"
  git fetch origin main
  TARGET_SHA="$(git rev-parse origin/main)"

  if [ "$previous_sha" != "$TARGET_SHA" ]; then
    git reset --hard "$TARGET_SHA"
    export DEPLOY_BOOTSTRAPPED=true DEPLOY_TARGET_SHA="$TARGET_SHA"
    # Re-execute fresh code so a deploy script update cannot mix old and new functions.
    reexecute_deploy "$@"
  fi

  echo "Deploying commit: $(git log -1 --oneline "$TARGET_SHA")"
}

# Replace this process with the fetched deploy script, preserving its arguments.
# Example: reexecute_deploy # inherits the deployment lock descriptor
reexecute_deploy() {
  exec "$SCRIPT_PATH" "$@"
}

# Load repository environment values and ensure the revision-marker directory exists.
# Example: load_environment # prepares STATE_DIR
load_environment() {
  if [ -f .env ]; then
    set -a
    # shellcheck source=/dev/null
    source .env
    set +a
  fi

  mkdir -p "$STATE_DIR"
}
