#!/usr/bin/env bash
# Run the real production deploy in a sandbox: a disposable GitHub runner with real images, migrations, and containers.
# Flow: set up the server → deploy current main → deploy this change over it → check the site and data.
# Runs only in GitHub Actions: it binds ports 80 and 443, writes /etc/letsencrypt, and uses production container names.

set -euo pipefail

SITE="https://be-original.ca"

# Deploy this change over current main on a stand-in server and check the result.
# Example: bash scripts/ci/rehearse-deploy.sh
main() {
  [ "${GITHUB_ACTIONS:-}" = true ] || fail "this rehearsal only runs in GitHub Actions"

  WORK="$(mktemp -d "${RUNNER_TEMP:?}/deploy-rehearsal.XXXXXX")"
  SERVER="$WORK/server"
  trap report_failure EXIT

  local current_main change
  current_main="$(git rev-parse origin/main)"
  change="$(git rev-parse HEAD)"

  step "Deploy current main"
  setup_server "$current_main"
  run_deploy
  query "CREATE TABLE public.rehearsal_data (id integer); INSERT INTO public.rehearsal_data VALUES (1);" > /dev/null

  step "Deploy this change over it"
  publish_to_main "$change"
  run_deploy
  assert_site_up
  assert_data_kept

  echo "Deploy rehearsal passed."
}

# Create the server checkout, its settings and certificate, and a running empty database.
# Example: setup_server "$current_main"
setup_server() {
  local revision="$1"

  git init -q --bare -b main "$WORK/origin.git"
  publish_to_main "$revision"
  git clone -q "$WORK/origin.git" "$SERVER"

  # Placeholder values only; this database and these containers disappear with the runner.
  cat > "$SERVER/.env" <<'ENV'
DB_USER=rehearsal
DB_PASSWORD=rehearsal
DB_NAME=rehearsal
JWT_SECRET=rehearsal
REFRESH_SECRET=rehearsal
FRONTEND_URL=https://be-original.ca
EMAIL_USER=rehearsal@example.invalid
EMAIL_PASS=rehearsal
EMAIL_FROM=rehearsal@example.invalid
ENV

  sudo mkdir -p /etc/letsencrypt/live/be-original.ca /var/www/certbot
  sudo openssl req -x509 -nodes -newkey rsa:2048 -days 1 -subj /CN=be-original.ca \
    -keyout /etc/letsencrypt/live/be-original.ca/privkey.pem \
    -out /etc/letsencrypt/live/be-original.ca/fullchain.pem 2> /dev/null

  (cd "$SERVER" && docker compose -f docker-compose.prod.yml up -d --wait db)
}

# Point the stand-in remote's main at a commit from this checkout.
# Example: publish_to_main "$change"
publish_to_main() {
  git push -q --force "$WORK/origin.git" "$1:refs/heads/main"
}

# Run the server's own deploy script with the command deploy.yml uses.
# Example: run_deploy
run_deploy() {
  (cd "$SERVER" && ./scripts/deploy/main.sh)
}

# Require nginx, the API, and an API route that reads the database to respond.
# Example: assert_site_up
assert_site_up() {
  local path
  for path in / /health /api/public/homepage/images; do
    curl --fail --silent --show-error --insecure --output /dev/null \
      --retry 5 --retry-delay 2 --retry-all-errors --max-time 10 \
      --resolve be-original.ca:443:127.0.0.1 "$SITE$path" || fail "$path did not respond"
  done
}

# Require the row written before this change was deployed.
# Example: assert_data_kept
assert_data_kept() {
  assert_equals 1 "$(query "SELECT count(*) FROM public.rehearsal_data")" "rows written before the deploy"
}

# Run SQL in the rehearsal database and print unformatted rows.
# Example: query "SELECT 1" # 1
query() {
  docker exec myapp_db psql -X -qtA --set=ON_ERROR_STOP=1 -U rehearsal -d rehearsal -c "$1"
}

# Assert two values match or fail with both.
# Example: assert_equals 1 "$count" "saved rows"
assert_equals() {
  [ "$1" = "$2" ] || fail "$3 (expected '$1', got '$2')"
}

# Print a heading for the next part of the rehearsal.
# Example: step "Deploy current main"
step() {
  printf '\n\n######## %s ########\n' "$1"
}

# Print container state and logs when the rehearsal fails.
# Example: report_failure # invoked by the EXIT trap
report_failure() {
  local exit_code=$?
  [ "$exit_code" -ne 0 ] || return 0

  docker ps -a
  local container
  for container in myapp_backend myapp_nginx myapp_db; do
    echo "--- $container"
    docker logs --tail 40 "$container" 2>&1 || true
  done
}

# Report a failed check and stop.
# Example: fail "the site did not respond"
fail() {
  echo "FAIL: $1" >&2
  exit 1
}

main "$@"
