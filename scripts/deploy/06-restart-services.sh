# shellcheck shell=bash
# Replace running services, verify their health, and record deployed revisions.

# Recreate the backend and require the replacement container to become healthy.
# Example: restart_backend
restart_backend() {
  local old_id container_id
  old_id="$(docker compose ps -q backend 2>/dev/null || true)"
  docker compose up -d --no-deps --force-recreate backend
  container_id="$(wait_for_replacement backend "$old_id")"

  echo "Waiting for backend to become healthy..."
  wait_for_healthy_backend "$container_id"
  echo "Backend is healthy."
}

# Poll Docker health until the replacement backend is healthy or the attempt bound expires.
# Example: wait_for_healthy_backend "$container_id" 30
wait_for_healthy_backend() {
  local container_id="$1"
  local attempts="${2:-30}"
  local status=""

  for _ in $(seq 1 "$attempts"); do
    status="$(docker inspect --format='{{.State.Health.Status}}' "$container_id" 2>/dev/null || true)"
    if [ "$status" = healthy ]; then
      return
    fi
    sleep 2
  done

  echo "ERROR: Backend failed to become healthy within $((attempts * 2))s" >&2
  docker logs --tail 50 "$container_id" >&2
  exit 1
}

# Wait for a new container ID for the service and print it to stdout.
# Example: container_id="$(wait_for_replacement backend "$old_id" 15)"
wait_for_replacement() {
  local service="$1"
  local old_id="$2"
  local attempts="${3:-15}"
  local container_id=""

  for _ in $(seq 1 "$attempts"); do
    container_id="$(docker compose ps -q "$service" 2>/dev/null || true)"
    if [ -n "$container_id" ] && [ "$container_id" != "$old_id" ]; then
      printf '%s\n' "$container_id"
      return
    fi
    sleep 2
  done

  echo "ERROR: New $service container did not appear within $((attempts * 2))s" >&2
  exit 1
}

# Recreate nginx and verify its running state, configuration, and built entry file.
# Example: restart_frontend
restart_frontend() {
  local old_id container_id
  old_id="$(docker compose ps -q nginx 2>/dev/null || true)"
  docker compose up -d --no-deps --force-recreate nginx
  container_id="$(wait_for_replacement nginx "$old_id")"

  if [ "$(docker inspect -f '{{.State.Running}}' "$container_id" 2>/dev/null || true)" != true ]; then
    echo "ERROR: New nginx container is not running" >&2
    docker logs --tail 50 "$container_id" >&2
    exit 1
  fi

  docker exec "$container_id" nginx -t
  docker exec "$container_id" test -s /usr/share/nginx/html/index.html
  echo "Frontend/nginx is running with a valid configuration and built index."
}

# Atomically publish a deployed component revision under STATE_DIR.
# Example: write_revision frontend "$TARGET_SHA"
write_revision() {
  local component="$1"
  local revision="$2"
  local temp_marker

  temp_marker="$(mktemp "$STATE_DIR/.${component}-revision.XXXXXX")"
  printf '%s\n' "$revision" > "$temp_marker"
  mv "$temp_marker" "$STATE_DIR/${component}-revision"
}

# Publish TARGET_SHA for every component after deployment succeeds.
# Example: record_all_revisions
record_all_revisions() {
  write_revision backend "$TARGET_SHA"
  write_revision frontend "$TARGET_SHA"
  write_revision infrastructure "$TARGET_SHA"
}

# Print the deployed commit after all required gates and markers complete.
# Example: deployment_complete
deployment_complete() {
  echo ""
  echo "=========================================="
  echo "Deploy complete: $(git log -1 --oneline "$TARGET_SHA")"
  echo "=========================================="
}
