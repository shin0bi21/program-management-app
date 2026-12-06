#!/usr/bin/env bash
# Prepare backend test services, then run the youth suite.
set -euo pipefail
cd "$(dirname "$0")" || exit

exec bash ./_run-backend-suite.sh "Youth" "test:youth" "$@"
