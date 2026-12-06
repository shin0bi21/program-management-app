#!/usr/bin/env bash
# Validate one or more frontend test owner paths, skip empty owners, and preserve Vitest's exit code.
set -euo pipefail
cd "$(dirname "$0")/../../.." || exit

if [ "$#" -lt 2 ]; then
  echo "Usage: $0 <label> <frontend-path>..." >&2
  exit 2
fi

LABEL="$1"
shift
TARGETS=("$@")

echo ""
echo "Running ${LABEL} frontend tests..."
echo "------------------------------------------"

has_tests=false
for target in "${TARGETS[@]}"; do
  if find "frontend/$target" \( -name '*.test.ts' -o -name '*.test.tsx' \) -print -quit 2>/dev/null | grep -q .; then
    has_tests=true
    break
  fi
done

if [ "$has_tests" = false ]; then
  echo ""
  echo "No ${LABEL} frontend tests found under ${TARGETS[*]}. Skipping."
  exit 0
fi

status=0
(cd frontend && npm test -- "${TARGETS[@]}") || status=$?

if [ "$status" -eq 0 ]; then
  echo ""
  echo "${LABEL} frontend tests passed!"
else
  echo "" >&2
  echo "${LABEL} frontend tests failed! See output above." >&2
  exit "$status"
fi
