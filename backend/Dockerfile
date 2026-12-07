# ── Shared base ──────────────────────────────────────────────────────────────
FROM node:24-alpine AS base
# postgresql18-client: psql used by update-schemas.ts migrations
# Pinned to major version 18 to match postgres:18-alpine server image.
# Bump this only when the server image is also bumped.
# curl: healthcheck in docker-compose.prod.yml
RUN apk add --no-cache postgresql18-client curl
WORKDIR /app

# ── Development stage ─────────────────────────────────────────────────────────
# Code and CMD are overridden by docker-compose.dev.yml volume mounts + command.
FROM base AS dev
EXPOSE 5001
CMD ["tail", "-f", "/dev/null"]

# ── Build stage — compile TypeScript ─────────────────────────────────────────
FROM base AS builder
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# ── Production stage ──────────────────────────────────────────────────────────
FROM base AS prod
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist ./dist
# Keep SQL init files, manifests, and incremental migrations beside compiled scripts.
COPY --from=builder /app/db ./dist/db
EXPOSE 5001
CMD ["npm", "start"]
