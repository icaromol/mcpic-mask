# syntax=docker/dockerfile:1

# Build: install with the locked dependencies, build the static site, and render the
# security headers for nginx from security-headers.ts (the single source).
FROM node:26-slim@sha256:0266f6c9d930c7e62881a56f737231ea23fc02b0e96703da0784a09032f71389 AS build
WORKDIR /app
# pnpm fetches @mcpic/config, pinned to a commit on GitHub, with git.
RUN apt-get update \
    && apt-get install --yes --no-install-recommends ca-certificates git \
    && rm -rf /var/lib/apt/lists/*
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN v=$(node -p "require('./package.json').packageManager.slice(5)") \
    && npm install --global --allow-scripts=pnpm "pnpm@$v"
# No sources yet, so `prepare` (the package build) cannot run; no dependency runs a script either.
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY . .
RUN pnpm build && node docker/headers-conf.ts > shotmask-headers.conf

# Serve: static files only, no Node at runtime, no network access needed.
FROM nginxinc/nginx-unprivileged:1.30.6-alpine@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/shotmask-headers.conf /etc/nginx/shotmask-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html
USER 101
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -q --spider http://127.0.0.1:8080/ || exit 1
