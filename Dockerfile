FROM node:22-bookworm-slim AS builder
WORKDIR /app

# Install frontend + SDK build dependencies cleanly (using vendored @graft/npm-carebridge-core tarball)
COPY package.json package-lock.json ./
COPY vendor ./vendor
RUN npm ci

# Install & compile Graftcode Node.js backend service module
COPY services/carebridge-core/package.json services/carebridge-core/package-lock.json ./services/carebridge-core/
RUN cd services/carebridge-core && npm ci
COPY services/carebridge-core ./services/carebridge-core
RUN cd services/carebridge-core && npm run build

# Build Vite production frontend bundle -> /app/dist
COPY index.html vite.config.js ./
COPY scripts ./scripts
COPY public ./public
COPY src ./src
RUN npm run build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=10000
ENV GG_BIN=/usr/local/bin/gg

# Install minimal runtime tools and non-interactively fetch Linux Graftcode Gateway (gg)
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates curl unzip tar libicu72 libssl3 zlib1g \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /tmp/grft-install \
    && cd /tmp/grft-install \
    && curl -fsSL https://raw.githubusercontent.com/grft-dev/graftcode/refs/heads/main/cli/get.sh | sh -s -- get gg \
    && mv /tmp/grft-install/gg /usr/local/bin/gg \
    && chmod +x /usr/local/bin/gg \
    && rm -rf /tmp/grft-install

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
