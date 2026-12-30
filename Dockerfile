# 多阶段构建：同域单进程（静态前端 + API）
# 需要 Node 22+（node:sqlite）

FROM node:22-bookworm-slim AS build
WORKDIR /app

COPY package.json ./
COPY server/package.json ./server/
COPY client/package.json ./client/

# 不依赖可能含本地 file: 引用的 lock，按 package.json 安装
RUN npm install --prefix server --omit=dev \
  && npm install --prefix client

COPY client ./client
COPY server ./server

RUN npm run build --prefix client

FROM node:22-bookworm-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4000 \
    DATA_DIR=/data \
    TRUST_PROXY=true

COPY --from=build /app/server /app/server
COPY --from=build /app/client/dist /app/client/dist

RUN mkdir -p /data \
  && chown -R node:node /app /data

USER node
WORKDIR /app/server

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "--experimental-sqlite", "src/index.js"]
