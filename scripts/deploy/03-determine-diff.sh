# shellcheck shell=bash disable=SC2034
# Compare the last deployed revisions with the target and flag what changed.

# Last successfully deployed revision of each component.
FRONTEND_REVISION=""
BACKEND_REVISION=""
INFRASTRUCTURE_REVISION=""

# What changed since then; selects the steps to run.
FRONTEND_CHANGED=false
BACKEND_CHANGED=false
MIGRATIONS_CHANGED=false
INFRASTRUCTURE_CHANGED=false

FRONTEND_PATHS=(
  frontend/src
  frontend/public
  frontend/index.html
  frontend/package.json
  frontend/package-lock.json
  frontend/vite.config.ts
  frontend/tsconfig.json
  frontend/tsconfig.node.json
  backend/src/common/contracts
  ':(glob)backend/src/features/**/contracts/**'
)

BACKEND_PATHS=(
  backend/src
  backend/db
  backend/package.json
  backend/package-lock.json
  backend/tsconfig.json
  backend/tsconfig.build.json
)

# Read each component revision, retaining empty values when history is unavailable.
# Example: load_revision_state # populates the three revision globals
load_revision_state() {
  FRONTEND_REVISION="$(read_revision frontend)"
  BACKEND_REVISION="$(read_revision backend)"
  INFRASTRUCTURE_REVISION="$(read_revision infrastructure)"
}

# Print a component marker only when it resolves to an existing commit.
# Example: read_revision frontend
read_revision() {
  local component="$1"
  local marker="$STATE_DIR/${component}-revision"
  local revision=""

  if [ -s "$marker" ]; then
    revision="$(tr -d '[:space:]' < "$marker")"
  fi

  if [ -n "$revision" ] && git cat-file -e "${revision}^{commit}" 2>/dev/null; then
    printf '%s' "$revision"
  fi
}

# Succeed when history is missing or any supplied path differs from TARGET_SHA.
# Example: revision_changed "$BACKEND_REVISION" backend/src
revision_changed() {
  local revision="$1"
  shift

  [ -z "$revision" ] || ! git diff --quiet "$revision" "$TARGET_SHA" -- "$@"
}

# Classify component, migration, and infrastructure changes from recorded revisions.
# Example: classify_changes # sets FRONTEND_CHANGED, BACKEND_CHANGED, MIGRATIONS_CHANGED, INFRASTRUCTURE_CHANGED
classify_changes() {
  if revision_changed "$FRONTEND_REVISION" "${FRONTEND_PATHS[@]}"; then
    FRONTEND_CHANGED=true
  fi

  if revision_changed "$BACKEND_REVISION" "${BACKEND_PATHS[@]}"; then
    BACKEND_CHANGED=true
  fi

  if revision_changed "$BACKEND_REVISION" backend/db; then
    MIGRATIONS_CHANGED=true
  fi

  classify_infrastructure_changes
  if [ "$INFRASTRUCTURE_CHANGED" = true ]; then
    FRONTEND_CHANGED=true
    BACKEND_CHANGED=true
    MIGRATIONS_CHANGED=true
  fi
}

# Classify infrastructure changes conservatively; unknown paths trigger a full deploy.
# Example: classify_infrastructure_changes # sets INFRASTRUCTURE_CHANGED
classify_infrastructure_changes() {
  if [ -z "$INFRASTRUCTURE_REVISION" ]; then
    INFRASTRUCTURE_CHANGED=true
    return
  fi

  local path
  while IFS= read -r path; do
    case "$path" in
      frontend/Dockerfile|frontend/.dockerignore|\
      backend/Dockerfile|backend/.dockerignore|\
      docker-compose.prod.yml|nginx.conf|scripts/deploy/*)
        INFRASTRUCTURE_CHANGED=true
        ;;
      frontend/*|backend/*|\
      .agents/*|.github/*|docs/*|AGENTS.md|README.md|.gitignore|.codexignore|.env.example|\
      docker-compose.dev.yml|eslint.config.js|package.json|package-lock.json|tsconfig.json|\
      scripts/architecture/*|scripts/dev/*|scripts/eslint/*|scripts/reports/*|\
      scripts/ci/*|scripts/scaffold/*|scripts/shared/*|"")
        ;;
      *)
        echo "Conservative full deploy: unclassified production path '$path'."
        INFRASTRUCTURE_CHANGED=true
        ;;
    esac
  done < <(git diff --name-only "$INFRASTRUCTURE_REVISION" "$TARGET_SHA")
}

# Print the selected target and component flags without changing deployment state.
# Example: print_deployment_summary
print_deployment_summary() {
  echo ""
  echo "=========================================="
  echo "SMART DEPLOY"
  echo "=========================================="
  echo "Target:         $TARGET_SHA"
  echo "Frontend:       $FRONTEND_CHANGED"
  echo "Backend:        $BACKEND_CHANGED"
  echo "Migrations:     $MIGRATIONS_CHANGED"
  echo "Infrastructure: $INFRASTRUCTURE_CHANGED"
}
