#!/usr/bin/env bash
# Prepare backend test services, run one backend npm test script, and preserve its exit code.
set -euo pipefail
cd "$(dirname "$0")/../../.." || exit

if [ "$#" -lt 2 ]; then
  echo "Usage: $0 <label> <npm-script> [vitest-args...]" >&2
  exit 2
fi

LABEL="$1"
SCRIPT="$2"
shift 2

source scripts/tests/backend/_docker-health.sh

echo ""
echo "Running ${LABEL} backend tests..."
echo "------------------------------------------"

status=0
if [ "$#" -gt 0 ]; then
  docker compose exec -T -e NODE_ENV=test backend npm run "$SCRIPT" -- "$@" || status=$?
else
  docker compose exec -T -e NODE_ENV=test backend npm run "$SCRIPT" || status=$?
fi

if [ "$status" -eq 0 ]; then
  echo ""
  echo "${LABEL} backend tests passed!"
else
  echo "" >&2
  echo "${LABEL} backend tests failed! See output above." >&2
  exit "$status"
fi
