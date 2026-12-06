#!/usr/bin/env bash
# DOWNLOAD SERVER DATA — save a verified production archive locally over SSH.
# Flow: parse options → acquire snapshot → report retained files.

set -euo pipefail
umask 077

script_directory="$(cd "$(dirname "$0")" && pwd -P)"
# shellcheck source=scripts/dev/helpers/common.sh
source "$script_directory/helpers/common.sh"
# shellcheck source=scripts/dev/helpers/snapshot-server-data.sh
source "$script_directory/helpers/snapshot-server-data.sh"

download_host=''
download_destination=''
download_identity=''
download_container='myapp_backend'

# Validate snapshot options, acquire the archive, and report retained paths.
# Example: main "$@"
main() {
  parse_args "$@"

  local snapshot_archive
  snapshot_archive="$(snapshot_server_data "$download_host" "$download_destination" "$download_identity" "$download_container")"

  printf 'Snapshot saved: %s\nManifest: %s\nSHA-256: %s\n' \
    "$snapshot_archive" \
    "$snapshot_archive.txt" \
    "$snapshot_archive.sha256"
}

# Parse CLI flags before contacting the remote host.
# Example: parse_args "$@"
parse_args() {
  while [ "$#" -gt 0 ]; do
    case "$1" in
      --host)
        require_option_value "$1" "$#" "${2:-}"
        download_host="$2"
        shift 2
        ;;
      --destination)
        require_option_value "$1" "$#" "${2:-}"
        download_destination="$2"
        shift 2
        ;;
      --identity)
        require_option_value "$1" "$#" "${2:-}"
        download_identity="$2"
        shift 2
        ;;
      --container)
        require_option_value "$1" "$#" "${2:-}"
        download_container="$2"
        shift 2
        ;;
      -h|--help)
        usage
        exit 0
        ;;
      *)
        usage_error "Unknown option: $1"
        ;;
    esac
  done
}

# Print source and private destination options without contacting production.
# Example: bash scripts/dev/download-server-data.sh --help
usage() {
  cat <<'USAGE'
Usage: bash scripts/dev/download-server-data.sh --host SSH_TARGET --destination DIRECTORY [--identity KEY_PATH] [--container NAME]
       bash scripts/dev/download-server-data.sh -h | --help

Stream a PostgreSQL custom-format archive over SSH into an existing local directory.
The source database is read-only. This command does not restore data or copy uploads.
SSH_TARGET can be a configured SSH alias or user@hostname. Default backend container: myapp_backend.
Requires ssh, shasum or sha256sum, and a deployed backend with the snapshot-server-data exporter.
  -h, --help  Show this help before starting the operation.
USAGE
}

main "$@"
