#!/usr/bin/env bash
# RESET MIGRATIONS — host wrapper around `npm run db:reset-migrations` inside the local backend container.
# Uses disposable temporary databases on the running PostgreSQL instance; never stops or modifies the dev DB.

set -euo pipefail

# Print usage before checking Docker prerequisites.
# Example: bash scripts/dev/reset-migrations.sh --help
usage() {
  cat <<'USAGE'
Usage: bash scripts/dev/reset-migrations.sh [--force] [--help]

Collapse incremental SQL migrations into fresh backend/db/schema/init.sql and
backend/db/data/init.sql files using disposable temporary databases.
  --force     Re-dump init files even when no incremental migrations exist.
  -h, --help  Show help without touching Docker or PostgreSQL.

Requires local Docker with the backend and db containers running.
Existing databases adopt the new baseline automatically on their next db:migrate.
USAGE
}

for arg in "$@"; do
  case "$arg" in
    -h|--help)
      usage
      exit 0
      ;;
  esac
done

if [[ "$(docker context inspect --format '{{.Endpoints.docker.Host}}')" != unix://* ]]; then
  printf 'ERROR: A local Docker context is required\n' >&2
  exit 1
fi

repo="$(cd "$(dirname "$0")/../.." && pwd -P)"
docker compose --project-directory "$repo" -f "$repo/docker-compose.dev.yml" \
  exec -T backend npm run db:reset-migrations -- "$@"
