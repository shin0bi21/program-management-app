#!/usr/bin/env bash
# Rehearse a production deploy on a disposable GitHub runner with real images, migrations, and containers.
# Flow: deploy current main → deploy this change over it → redeploy unchanged → fail a migration → recover.
# Runs only in GitHub Actions: it binds ports 80 and 443, writes /etc/letsencrypt, and uses production container names.

set -euo pipefail

SITE="https://be-original.ca"
MIGRATIONS="backend/db/schema/migrations"

# Run each deploy against a stand-in server checkout and check the site after it.
# Example: bash scripts/ci/rehearse-deploy.sh
main() {
  [ "${GITHUB_ACTIONS:-}" = true ] || fail "this rehearsal only runs in GitHub Actions"

  WORK="$(mktemp -d "${RUNNER_TEMP:?}/deploy-rehearsal.XXXXXX")"
  SERVER="$WORK/server"
  OUTPUT="$WORK/output"
  trap report_failure EXIT

  local current_main change
  current_main="$(git rev-parse origin/main)"
  change="$(git rev-parse HEAD)"

  step "Set up a server running current main"
  setup_server "$current_main"
  run_deploy
  assert_deployed "$current_main"
  query "CREATE TABLE public.rehearsal_data (id integer); INSERT INTO public.rehearsal_data VALUES (1);" > /dev/null

  step "Deploy this change with main's deploy script"
  publish_to_main "$change"
  run_deploy
  assert_deployed "$change"
  assert_data_kept

  step "Deploy again with nothing new"
  local containers
  containers="$(container_ids)"
  run_deploy
  assert_equals "$containers" "$(container_ids)" "an unchanged deploy replaced containers"

  step "Fail a migration and restore the database"
  local backend_container
  backend_container="$(docker inspect -f '{{.Id}}' myapp_backend)"
  commit_migration 2099-01-01_1_rehearsal_first.sql "CREATE TABLE public.rehearsal_leftover (id integer);"
  commit_migration 2099-01-01_2_rehearsal_second.sql "SELECT 1 / 0;"
  if run_deploy; then
    fail "a failed migration did not fail the deploy"
  fi
  grep -q "Database restored." "$OUTPUT" || fail "the database was not restored"
  assert_equals "" "$(query "SELECT to_regclass('public.rehearsal_leftover')")" "the restore kept a migrated table"
  assert_data_kept
  assert_equals "$backend_container" "$(docker inspect -f '{{.Id}}' myapp_backend)" "a failed migration replaced the backend"
  assert_equals "$change" "$(cat "$SERVER/.deploy-state/backend-revision")" "recorded backend after a failed deploy"
  assert_site_up

  step "Recover by deploying a fixed migration"
  commit_migration 2099-01-01_2_rehearsal_second.sql "SELECT 1;"
  run_deploy
  assert_equals "rehearsal_leftover" "$(query "SELECT to_regclass('public.rehearsal_leftover')")" "migrated table after recovery"
  assert_deployed "$(git -C "$SERVER" rev-parse origin/main)"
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
  git -C "$SERVER" config user.name "Deploy Rehearsal"
  git -C "$SERVER" config user.email "deploy-rehearsal@example.invalid"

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

# Commit one migration to the stand-in remote's main without touching the server checkout.
# Example: commit_migration 2099-01-01_1_example.sql "SELECT 1;"
commit_migration() {
  local file="$1"
  local statement="$2"
  local author="$WORK/author"

  rm -rf "$author"
  git clone -q "$WORK/origin.git" "$author"
  printf '%s\n' "$statement" > "$author/$MIGRATIONS/$file"
  git -C "$author" add "$MIGRATIONS/$file"
  git -C "$author" -c user.name="Deploy Rehearsal" -c user.email="deploy-rehearsal@example.invalid" \
    commit -q -m "Rehearse $file"
  git -C "$author" push -q origin main
}

# Run the server's own deploy script with the command deploy.yml uses, keeping its output.
# Example: run_deploy
run_deploy() {
  (cd "$SERVER" && ./scripts/deploy/main.sh) 2>&1 | tee "$OUTPUT"
}

# Require every component to be recorded at the revision and the site to respond.
# Example: assert_deployed "$change"
assert_deployed() {
  local revision="$1"

  grep -q "Deploy complete" "$OUTPUT" || fail "the deploy did not report completion"
  assert_equals "$revision" "$(git -C "$SERVER" rev-parse HEAD)" "server checkout"
  assert_equals "$revision" "$(cat "$SERVER/.deploy-state/infrastructure-revision")" "recorded infrastructure"
  assert_site_up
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

# Print the running service container IDs.
# Example: container_ids
container_ids() {
  docker inspect -f '{{.Id}}' myapp_backend myapp_nginx myapp_db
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
# Example: step "Deploy again with nothing new"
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
