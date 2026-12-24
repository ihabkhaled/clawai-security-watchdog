# Security Watchdog service image. The dashboard has its own image (dashboard/Dockerfile).

# The version comes from .nvmrc through node-runtime.yml (compose) or --build-arg. No default on purpose.
ARG NODE_VERSION

FROM node:${NODE_VERSION}-bookworm-slim AS base
# Refuses a base image whose Node is not the version asked for.
ARG NODE_VERSION
RUN node -e "if(process.versions.node!==process.env.NODE_VERSION){console.error('Node '+process.version+' is not the NODE_VERSION build argument '+process.env.NODE_VERSION);process.exit(1)}"
# Debian base, not Alpine: the native TypeScript compiler ships glibc binaries only.
WORKDIR /app

# Every dependency comes from the committed lockfile. Only manifests are copied here, so a source
# change reinstalls nothing.
FROM base AS deps
COPY package.json package-lock.json ./
RUN --mount=type=cache,id=watchdog-npm,target=/root/.npm \
  npm ci --ignore-scripts --no-audit --no-fund

FROM base AS prod-deps
COPY package.json package-lock.json ./
RUN --mount=type=cache,id=watchdog-npm,target=/root/.npm \
  npm ci --omit=dev --ignore-scripts --no-audit --no-fund
RUN mkdir -p node_modules

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json tsconfig*.json ./
COPY src ./src
RUN npm run build

FROM base AS runner
# The server runs `node` only. npm carries its own libraries, which fail image scans.
RUN apt-get update && apt-get upgrade -y --no-install-recommends \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
ENV NODE_ENV=production
RUN addgroup --system --gid 1001 watchdog \
  && adduser --system --uid 1001 --ingroup watchdog watchdog
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY package.json ./
# The retention archive volume copies this owner while it is empty. Root-owned, no archive can be
# written and retention never deletes anything.
RUN mkdir -p /var/lib/watchdog/archive /block-outbox \
  && chown 1001:1001 /var/lib/watchdog/archive /block-outbox
ENV WATCHDOG_OFFSITE_ARCHIVE_PATH=/var/lib/watchdog/archive
USER 1001:1001

# The admin API listens on 4100. It is for the internal network only: never publish it to the
# internet. No EXPOSE on purpose.
HEALTHCHECK --interval=15s --timeout=10s --start-period=30s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.WATCHDOG_ALERTING_HTTP_PORT||4100)+'/api/v1/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main.js"]
