FROM node:24-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
# The backend's contracts arrive through the `contracts` build context, placed where
# backend/src/contracts sits relative to frontend/, so relative imports resolve.
COPY --from=contracts . /backend/src/contracts
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
