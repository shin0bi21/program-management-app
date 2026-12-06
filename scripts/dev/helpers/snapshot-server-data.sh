# shellcheck shell=bash
# Shared server-snapshot transfer for import-server-data.sh and download-server-data.sh.
# Usage: snapshot_server_data HOST DESTINATION [IDENTITY] [CONTAINER]
# Prints the published local archive path; caller owns retention of published files.
# Runs in a subshell so its traps and private settings cannot replace caller handlers.

snapshot_server_data() (
  set -euo pipefail
  # Keep staging directories and live database archives owner-only (0700/0600).
  umask 077

  local helpers_dir
  helpers_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
  # shellcheck source=scripts/dev/helpers/common.sh
  source "$helpers_dir/common.sh"

  # 1. Read and validate caller arguments before opening SSH or creating files.
  local host="${1:-}"
  local destination="${2:-}"
  local identity="${3:-}"
  local container="${4:-myapp_backend}"

  validate_snapshot_inputs "$host" "$destination" "$container"
  destination="$(cd "$destination" && pwd -P)"

  local ssh_options=(-T -o BatchMode=yes)
  if [ -n "$identity" ]; then
    ssh_options+=(-i "$identity")
  fi

  # 2. Allocate a private staging directory and register cleanup before streaming.
  local stamp work suffix archive_name
  stamp="$(date -u '+%Y%m%dT%H%M%SZ')"
  work="$(mktemp -d "$destination/.snapshot-$stamp.XXXXXX")"
  suffix="${work##*.}"
  archive_name="production-$stamp-$suffix.dump"

  local archive_path="$destination/$archive_name"
  local manifest_path="$archive_path.txt"
  local checksum_path="$archive_path.sha256"
  local published=false
  local linked_files=()

  # Invoked by the subshell EXIT trap to remove staging and partial publications.
  # shellcheck disable=SC2317,SC2329
  cleanup_snapshot() {
    local status=$?
    trap - EXIT INT TERM

    rm -rf "$work"
    if [ "$published" != true ] && [ "${#linked_files[@]}" -gt 0 ]; then
      rm -f "${linked_files[@]}"
    fi

    exit "$status"
  }
  trap cleanup_snapshot EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM

  # 3. Stream a verified PostgreSQL custom archive from the remote backend container.
  printf 'Downloading database snapshot from %s...\n' "$host" >&2
  stream_remote_archive "$host" "$container" "$work/archive" "${ssh_options[@]}"

  # 4. Validate the archive magic header and generate its manifest and SHA-256.
  [ "$(head -c 5 "$work/archive")" = 'PGDMP' ] \
    || fail 'Downloaded file is not a PostgreSQL custom archive'

  write_snapshot_metadata "$work" "$stamp" "$host" "$container" "$archive_name"

  # 5. Publish all three files atomically via hard links (refuses overwriting existing files).
  ln "$work/archive" "$archive_path"
  linked_files+=("$archive_path")

  ln "$work/manifest" "$manifest_path"
  linked_files+=("$manifest_path")

  ln "$work/checksums" "$checksum_path"
  linked_files+=("$checksum_path")

  published=true
  printf '%s\n' "$archive_path"
)

# Validate SSH target, container identifier, required tools, and non-repo destination.
# Example: validate_snapshot_inputs "$host" "$destination" "$container"
validate_snapshot_inputs() {
  local host="$1"
  local destination="$2"
  local container="$3"

  require_ssh_target "$host"
  [ -n "$destination" ] || fail '--destination is required'
  [ -d "$destination" ] || fail 'Destination must be an existing directory'

  [[ "$container" =~ ^[a-zA-Z0-9][a-zA-Z0-9_.-]*$ ]] || fail 'Invalid container name'

  # Refuse destinations inside the Git checkout so raw live data can never be committed.
  local resolved_destination repo_root
  resolved_destination="$(cd "$destination" && pwd -P)"
  repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd -P)"
  case "$resolved_destination/" in
    "$repo_root/"*) fail 'Choose a destination outside this repository for live data' ;;
  esac

  command -v ssh >/dev/null 2>&1 || fail 'ssh is required'
}

# Export and stream a verified PostgreSQL custom archive from the remote backend container.
# Only the validated container name enters the remote shell; DB credentials stay inside the container.
# Example: stream_remote_archive "$host" "$container" "$work/archive" "${ssh_options[@]}"
stream_remote_archive() {
  local host="$1"
  local container="$2"
  local output_path="$3"
  shift 3

  # shellcheck disable=SC2029
  if ! ssh "$@" "$host" "sh -s -- $container" > "$output_path" <<'REMOTE'
set -eu
docker exec -i "$1" sh -s <<'CONTAINER'
set -eu
# Keep transient container dumps owner-only (0600) so production data is never world-readable.
umask 077

if [ ! -f dist/db/scripts/snapshot-server-data.js ]; then
  printf 'ERROR: The deployed backend lacks dist/db/scripts/snapshot-server-data.js; update the backend before exporting.\n' >&2
  exit 1
fi

work="$(mktemp -d /tmp/database-snapshot.XXXXXX)"
finish_snapshot() {
  status=$?
  trap - EXIT INT TERM
  rm -f "$work/archive.dump"

  if [ "$status" -eq 0 ]; then
    rm -rf "$work"
  else
    printf 'Snapshot export failed; private diagnostics retained in backend container at %s\n' "$work" >&2
  fi
  exit "$status"
}
trap finish_snapshot EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Progress belongs on stderr; stdout carries only the verified binary archive.
node dist/db/scripts/snapshot-server-data.js --output "$work/archive.dump" >&2
[ "$(head -c 5 "$work/archive.dump")" = PGDMP ] || {
  printf 'ERROR: Backend exporter did not produce a PostgreSQL custom archive.\n' >&2
  exit 1
}
cat "$work/archive.dump"
CONTAINER
REMOTE
  then
    fail 'Snapshot download failed; incomplete files were removed'
  fi
}

# Write the human-readable manifest and SHA-256 checksum beside the staged archive.
# Example: write_snapshot_metadata "$work" "$stamp" "$host" "$container" "$archive_name"
write_snapshot_metadata() {
  local work="$1"
  local stamp="$2"
  local host="$3"
  local container="$4"
  local archive_name="$5"

  cat > "$work/manifest" <<MANIFEST
Captured at (UTC): $stamp
Source SSH target: $host
Backend exporter container: $container
Archive: $archive_name
Format: PostgreSQL custom archive (pg_dump)
Contents: Database schema, records, and migration history. Uploaded files are not included.
Data handling: Raw live data; not anonymized. Do not commit or share publicly.
MANIFEST

  local digest
  digest="$(sha256_file "$work/archive")"
  printf '%s  %s\n' "$digest" "$archive_name" > "$work/checksums"
}
