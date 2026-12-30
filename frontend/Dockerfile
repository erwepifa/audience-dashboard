# syntax=docker/dockerfile:1
FROM node:24-alpine AS source
WORKDIR /app
RUN npm install --global pnpm@10.32.1
COPY package.json pnpm-lock.yaml .npmrc ./
RUN pnpm install --frozen-lockfile
COPY . .

# Contrôles : style, types, tests et compilation.
FROM source AS check
RUN pnpm lint && pnpm typecheck && pnpm test && pnpm build

FROM source AS build
RUN pnpm build
# nginx envoie directement les versions déjà compressées.
RUN find dist -type f \( -name '*.js' -o -name '*.css' -o -name '*.svg' -o -name '*.html' \) -exec gzip -9 -k {} +

FROM nginx:1.29-alpine AS runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
COPY THIRD_PARTY_LICENSES.txt /usr/share/nginx/html/
EXPOSE 80
