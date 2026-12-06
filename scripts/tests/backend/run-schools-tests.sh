#!/usr/bin/env bash
# Prepare backend test services, then run the schools suite.
set -euo pipefail
cd "$(dirname "$0")" || exit

exec bash ./_run-backend-suite.sh "Schools" "test:schools" "$@"
