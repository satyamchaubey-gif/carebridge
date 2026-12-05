FROM node:22-bookworm-slim AS builder
WORKDIR /app

# Install frontend + SDK build dependencies cleanly (using vendored @graft/npm-carebridge-core tarball)
COPY package.json package-lock.json ./
COPY vendor ./vendor
RUN NODE_ENV=development npm ci

# Install & compile Graftcode Node.js backend service module
COPY services/carebridge-core/package.json services/carebridge-core/package-lock.json ./services/carebridge-core/
RUN cd services/carebridge-core && NODE_ENV=development npm ci
COPY services/carebridge-core ./services/carebridge-core
RUN cd services/carebridge-core && npm run build

# Build Vite production frontend bundle -> /app/dist
COPY index.html vite.config.js ./
COPY scripts ./scripts
COPY public ./public
COPY src ./src
RUN SKIP_GG_DOWNLOAD=1 NODE_ENV=development npm run build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=10000
ENV GG_BIN=/usr/local/bin/gg
ENV DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1

# Install minimal runtime tools and fetch official Linux Graftcode Gateway (gg) release archive directly
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates curl tar libicu72 libssl3 zlib1g \
    && rm -rf /var/lib/apt/lists/* \
    && ARCH="$(dpkg --print-architecture)" \
    && case "$ARCH" in amd64) GG_ARCH=amd64 ;; arm64) GG_ARCH=arm64 ;; *) GG_ARCH=amd64 ;; esac \
    && mkdir -p /tmp/gg-dl \
    && curl -fsSL "https://github.com/grft-dev/graftcode-gateway/releases/latest/download/gg_linux_${GG_ARCH}.tar.gz" -o /tmp/gg-dl/gg.tar.gz \
    && tar -xzf /tmp/gg-dl/gg.tar.gz -C /tmp/gg-dl \
    && GG_FOUND="$(find /tmp/gg-dl -type f -name gg | head -n 1)" \
    && test -n "$GG_FOUND" \
    && mv "$GG_FOUND" /usr/local/bin/gg \
    && chmod 0755 /usr/local/bin/gg \
    && rm -rf /tmp/gg-dl

# Copy compiled frontend, Graftcode Node module (+ its prod deps), and production server
COPY package.json ./
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/services/carebridge-core/package.json ./services/carebridge-core/
COPY --from=builder /app/services/carebridge-core/dist ./services/carebridge-core/dist
COPY --from=builder /app/services/carebridge-core/node_modules ./services/carebridge-core/node_modules
COPY server/prod-server.mjs ./server/prod-server.mjs
COPY scripts/render-prepare.mjs ./scripts/render-prepare.mjs

EXPOSE 10000

CMD ["node", "server/prod-server.mjs"]
