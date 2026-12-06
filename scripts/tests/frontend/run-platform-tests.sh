#!/usr/bin/env bash
# Run app-shell, authentication, HTTP, and query tests in one Vitest invocation.
set -euo pipefail
cd "$(dirname "$0")" || exit

bash ./_run-vitest-path.sh "Platform" "src/app" "src/auth" "src/http" "src/query"
