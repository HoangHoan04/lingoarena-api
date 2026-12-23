# ---- build ----
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile --network-timeout 600000
COPY . .
RUN yarn build \
 && yarn install --frozen-lockfile --production --network-timeout 600000 \
 && yarn cache clean

# ---- runtime ----
FROM node:22-bookworm-slim
LABEL org.opencontainers.image.source="https://github.com/HoangHoan04/lingoarena-api"
ENV NODE_ENV=production \
    PORT=4300 \
    TZ=Asia/Ho_Chi_Minh
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends tini ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/package.json ./package.json
USER node
EXPOSE 4300
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD curl -fsS http://localhost:4300/health || exit 1
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "dist/main"]
