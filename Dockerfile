FROM node:24-bookworm-slim AS dependencies
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@11.19.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM dependencies AS build
COPY tsconfig.json ./
COPY src ./src
COPY web ./web
RUN pnpm build

FROM build AS production-dependencies
RUN pnpm prune --prod

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production WEB_HOST=0.0.0.0 WEB_PORT=3000 AUTO_START_ENTRIES=false TZ=UTC
WORKDIR /app
COPY --from=production-dependencies --chown=node:node /app/package.json ./
COPY --from=production-dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node web ./web
COPY --chown=node:node ops/container-entrypoint.mjs ops/healthcheck.mjs ops/backup.mjs ./ops/
RUN mkdir -p /app/data /app/runtime /app/config && chown node:node /app /app/data /app/runtime /app/config
USER node
EXPOSE 3000
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=15s --timeout=6s --start-period=5m --retries=4 CMD ["node", "ops/healthcheck.mjs"]
CMD ["node", "ops/container-entrypoint.mjs"]
