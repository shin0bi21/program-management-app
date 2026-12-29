#!/usr/bin/env bash
# DOWNLOAD SERVER DATA — save a production database snapshot locally over SSH.
# Flow: parse options → dump into a private staging folder → describe → publish the folder.

set -euo pipefail
# Keep downloaded production data owner-only (0700/0600).
umask 077

repo="$(cd "$(dirname "$0")/../.." && pwd -P)"

download_host=''
download_destination=''
download_staging=''

# Download the database into staging and publish the snapshot folder once it is complete.
# Example: main "$@"
main() {
  parse_args "$@"
  validate_destination

  local captured_at snapshot
  captured_at="$(date -u '+%Y%m%dT%H%M%SZ')"
  snapshot="$download_destination/production-$captured_at"
  [ ! -e "$snapshot" ] || fail "Snapshot already exists: $snapshot"

  trap cleanup EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM
  download_staging="$(mktemp -d "$download_destination/.snapshot-$captured_at.XXXXXX")"

  download_database
  describe_snapshot "$captured_at"

  mv "$download_staging" "$snapshot"
  printf 'Snapshot saved: %s\n' "$snapshot"
}

# Parse and validate CLI options before contacting the remote host.
# Example: parse_args "$@"
parse_args() {
  while [ "$#" -gt 0 ]; do
    case "$1" in
      --host)
        download_host="${2:-}"
        shift 2 || break
        ;;
      --destination)
        download_destination="${2:-}"
        shift 2 || break
        ;;
      -h|--help)
        usage
        exit 0
        ;;
      *)
        fail "Unknown option: $1 (see --help)" 2
        ;;
    esac
  done

  [ -n "$download_host" ] || fail '--host is required (see --help)' 2
  [ -n "$download_destination" ] || fail '--destination is required (see --help)' 2
  [[ "$download_host" =~ ^[a-zA-Z0-9_][a-zA-Z0-9_@.:-]*$ ]] || fail 'Invalid SSH target (see --help)' 2
}

# Print the options and output without contacting production.
# Example: bash scripts/dev/download-server-data.sh --help
usage() {
  cat <<'USAGE'
Usage: bash scripts/dev/download-server-data.sh --host SSH_TARGET --destination DIRECTORY
       bash scripts/dev/download-server-data.sh -h | --help

Saves the production database as DIRECTORY/production-TIMESTAMP/, containing
database.dump, SHA256SUMS, and manifest.txt. The source database is only read.
  --host SSH_TARGET        SSH alias or user@hostname. Set its key in your SSH config.
  --destination DIRECTORY  Existing directory outside this repository.
  -h, --help               Show this help before starting the operation.

Requires ssh and shasum. Uploaded files are not included.
Import the folder with scripts/dev/import-server-data.sh.
USAGE
}

# Resolve the destination and refuse this checkout, so live data can never be committed.
# Example: validate_destination
validate_destination() {
  [ -d "$download_destination" ] || fail 'Destination must be an existing directory'
  download_destination="$(cd "$download_destination" && pwd -P)"

  case "$download_destination/" in
    "$repo/"*) fail 'Choose a destination outside this repository for live data' ;;
  esac
}

# Stream pg_dump from the production database container; credentials stay inside it.
# Example: download_database
download_database() {
  printf 'Downloading the database from %s...\n' "$download_host"

  ssh -T -o BatchMode=yes "$download_host" 'sh -s' > "$download_staging/database.dump" <<'REMOTE' \
    || fail 'Database download failed; incomplete files were removed'
exec docker exec myapp_db sh -c '
  exec pg_dump --format=custom --no-owner --no-acl --no-tablespaces \
    --username="$POSTGRES_USER" --dbname="$POSTGRES_DB"
'
REMOTE

  # Anything the remote login prints to stdout would corrupt the start of the archive.
  [ "$(head -c 5 "$download_staging/database.dump")" = 'PGDMP' ] \
    || fail 'Downloaded file is not a PostgreSQL custom archive'
}

# Write the checksum and a short description beside the staged database.
# Example: describe_snapshot 20261229T063235Z
describe_snapshot() {
  local captured_at="$1"

  (cd "$download_staging" && shasum -a 256 database.dump > SHA256SUMS)

  cat > "$download_staging/manifest.txt" <<MANIFEST
Captured at (UTC): $captured_at
Source SSH target: $download_host
Contents: Database schema, records, and migration history. Uploaded files are not included.
Data handling: Raw live data; not anonymized. Do not commit or share publicly.
MANIFEST
}

# Preserve the exit status and remove staging; after publishing, the staging path no longer exists.
# Example: cleanup # invoked by the EXIT trap
cleanup() {
  local result=$?
  trap - EXIT INT TERM

  if [ -n "$download_staging" ]; then
    rm -rf "$download_staging"
  fi
  exit "$result"
}

# Print an error and exit; usage errors pass status 2.
# Example: fail '--host is required (see --help)' 2
fail() {
  printf 'ERROR: %s\n' "$1" >&2
  exit "${2:-1}"
}

main "$@"
