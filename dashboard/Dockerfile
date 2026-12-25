# Build the static files, then serve them with nginx as a non-root user.
# Build context is this folder:
#   docker build --build-arg NODE_VERSION="$(cat .nvmrc)" -t watchdog-dashboard ./dashboard
ARG NODE_VERSION

FROM node:${NODE_VERSION}-alpine AS build
ARG NODE_VERSION
RUN node -e "if(process.versions.node!==process.env.NODE_VERSION){console.error('Node '+process.version+' is not the NODE_VERSION build argument '+process.env.NODE_VERSION);process.exit(1)}"
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html tsconfig.json vite.config.ts ./
COPY src ./src
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.31-alpine
# Where the watchdog service is, as seen from this container.
ENV WATCHDOG_UPSTREAM=http://watchdog:4100 \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY nginx/security-headers.conf /etc/nginx/security-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
