#!/usr/bin/env bash
# Smart production deploy — run on the Lightsail server.
# Numbered files in this directory match the execution order below.

set -euo pipefail

DEPLOY_PARTS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck disable=SC2034 # Used by the sourced pull step.
SCRIPT_PATH="$DEPLOY_PARTS_DIR/$(basename "${BASH_SOURCE[0]}")"

for deploy_part in "$DEPLOY_PARTS_DIR"/[0-9][0-9]-*.sh; do
  # shellcheck source=/dev/null
  source "$deploy_part"
done
unset deploy_part

# Pull main, work out what changed, then build, migrate, restart, and record revisions.
# Example: main
main() {
  # 1. Set up.
  parse_arguments "$@"
  cd "$REPO_ROOT"
  export COMPOSE_FILE="docker-compose.prod.yml"
  initialize_process
  load_environment

  # 2. Pull main; the script re-executes itself when the checkout advances.
  pull_main "$@"

  # 3. Determine the diff. Infrastructure changes select every component.
  load_revision_state
  classify_changes
  print_deployment_summary

  # 4. Build every image first, so a failed build leaves the database and services untouched.
  if [ "$BACKEND_CHANGED" = true ]; then
    build_image backend
  fi
  if [ "$FRONTEND_CHANGED" = true ]; then
    build_image nginx
  fi

  # 5. Apply migrations with the new backend image.
  if [ "$BACKEND_CHANGED" = true ]; then
    apply_migrations
  fi

  # 6. Restart services, recording each revision once its health gate passes.
  if [ "$BACKEND_CHANGED" = true ]; then
    restart_backend
    write_revision backend "$TARGET_SHA"
  fi
  if [ "$FRONTEND_CHANGED" = true ]; then
    restart_frontend
    write_revision frontend "$TARGET_SHA"
  fi

  # Recorded last, so a deploy that fails partway runs in full next time.
  write_revision infrastructure "$TARGET_SHA"

  # 7. The deploy passed, so its snapshot is no longer needed.
  rm -f "$SNAPSHOT"

  echo ""
  echo "=========================================="
  echo "Deploy complete: $(git log -1 --oneline "$TARGET_SHA")"
  echo "=========================================="
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
