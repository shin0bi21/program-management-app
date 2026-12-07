# shellcheck shell=bash
# Shared helpers for scripts/dev/ maintenance and snapshot commands.
# Sourced by scripts/dev/*.sh and scripts/dev/helpers/snapshot-server-data.sh.

# Print a runtime failure message to stderr and exit nonzero.
# Example: fail "docker is required"
fail() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

# Print a CLI usage error and usage() to stderr, then exit with status 2.
# Example: usage_error "Unknown option: $1"
usage_error() {
  printf 'ERROR: %s\n' "$*" >&2
  usage >&2
  exit 2
}

# Require a non-empty option value that is not another flag.
# Example: require_option_value "$1" "$#" "${2:-}"
require_option_value() {
  local flag="$1"
  local remaining="$2"
  local value="${3:-}"

  if [ "$remaining" -lt 2 ] || [ -z "$value" ] || [[ "$value" == -* ]]; then
    usage_error "Missing value for $flag"
  fi
}

# Validate that an SSH target contains only safe host/alias characters.
# Example: require_ssh_target "$host"
require_ssh_target() {
  local target="$1"

  [ -n "$target" ] || fail '--host is required'
  [[ "$target" =~ ^[a-zA-Z0-9_][a-zA-Z0-9_@.:-]*$ ]] || fail 'Invalid SSH target'
}

# Require local Docker CLI bound to a local Unix socket (refuse remote contexts).
# Example: require_local_docker
require_local_docker() {
  command -v docker >/dev/null 2>&1 || fail 'docker is required'

  case "${DOCKER_HOST:-unix://local}" in
    unix://*) ;;
    *) fail 'A local Unix Docker socket is required' ;;
  esac

  local endpoint
  endpoint="$(docker context inspect --format '{{.Endpoints.docker.Host}}')"
  case "$endpoint" in
    unix://*) ;;
    *) fail 'Remote Docker contexts are not supported' ;;
  esac
}

# Compute the SHA-256 hex digest of a file using shasum or sha256sum.
# Example: hash="$(sha256_file "$archive")"
sha256_file() {
  local filepath="$1"
  local output

  if command -v shasum >/dev/null 2>&1; then
    output="$(shasum -a 256 "$filepath")"
  elif command -v sha256sum >/dev/null 2>&1; then
    output="$(sha256sum "$filepath")"
  else
    fail 'shasum or sha256sum is required'
  fi

  printf '%s\n' "${output%% *}"
}

# Verify a SHA-256 checksum file inside the given directory.
# Example: verify_sha256_file "$work_dir" "snapshot.dump.sha256"
verify_sha256_file() {
  local directory="$1"
  local checksum_file="$2"

  if command -v shasum >/dev/null 2>&1; then
    (cd "$directory" && shasum -a 256 -c "$checksum_file")
  elif command -v sha256sum >/dev/null 2>&1; then
    (cd "$directory" && sha256sum -c "$checksum_file")
  else
    fail 'shasum or sha256sum is required'
  fi
}

# Poll http://127.0.0.1:5001/health inside a container for up to 60 seconds.
# Pass --require-outbound-disabled first to also require DISABLE_OUTBOUND=true.
# Example: wait_for_backend_health docker compose exec -T backend
wait_for_backend_health() {
  local require_outbound_disabled=false
  if [ "${1:-}" = '--require-outbound-disabled' ]; then
    require_outbound_disabled=true
    shift
  fi

  local probe_script='
fetch("http://127.0.0.1:5001/health", { signal: AbortSignal.timeout(5000) })
  .then(response => process.exit(response.ok ? 0 : 1))
  .catch(() => process.exit(1));
'
  if [ "$require_outbound_disabled" = true ]; then
    probe_script='if (process.env.DISABLE_OUTBOUND !== "true") process.exit(1);'"$probe_script"
  fi

  local attempt
  for ((attempt = 1; attempt <= 30; attempt++)); do
    if "$@" node -e "$probe_script" >/dev/null 2>&1; then
      return 0
    fi
    if [ "$attempt" -lt 30 ]; then
      sleep 2
    fi
  done

  printf 'ERROR: Backend did not become healthy after 30 attempts; inspect its container logs.\n' >&2
  return 1
}
