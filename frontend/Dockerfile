FROM node:24-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
# Mount the source tree so relative imports resolve to the feature-owned contracts.
RUN --mount=type=bind,from=backend-source,target=/backend/src npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
