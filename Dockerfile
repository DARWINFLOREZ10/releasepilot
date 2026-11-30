# syntax=docker/dockerfile:1

FROM node:24-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:24-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:24-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    RELEASEPILOT_DB=/app/data/releasepilot.db

COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY docker-entrypoint.sh /usr/local/bin/releasepilot-entrypoint
RUN chmod 0755 /usr/local/bin/releasepilot-entrypoint \
 && mkdir -p /app/data \
 && chown node:node /app/data

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/api/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]

# The entrypoint starts as root only to hand the data directory to the node user,
# then replaces itself with the server running as node. See docker-entrypoint.sh.
ENTRYPOINT ["releasepilot-entrypoint"]
CMD ["node", "server.js"]
