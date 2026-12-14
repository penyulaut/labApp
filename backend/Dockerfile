FROM node:22-alpine

RUN apk add --no-cache tzdata

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src
COPY scripts ./scripts
COPY migrations ./migrations

RUN mkdir -p /app/private_uploads && chown -R node:node /app

USER node

ENV NODE_ENV=production \
    PORT=2045 \
    TZ=Asia/Jakarta \
    UPLOAD_ROOT=/app/private_uploads

EXPOSE 2045

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 2045) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]
