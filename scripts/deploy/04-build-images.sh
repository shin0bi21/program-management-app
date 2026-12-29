# shellcheck shell=bash
# Build production images before the database or running services change.

# Build the production image for the given compose service.
# Example: build_image backend
build_image() {
  local service="$1"

  echo ""
  echo "Building $service image..."
  docker compose build "$service"
}
