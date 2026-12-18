# syntax=docker/dockerfile:1
# Internal Employee — một image dùng cho cả web và worker (Tech Stack 15).
#   docker build -f docker/Dockerfile -t internal-employee:<phiên bản> --build-arg NEXT_PUBLIC_ORG_NAME="Tên đơn vị" .
# Máy build cần truy cập registry.npmjs.org, dl-cdn.alpinelinux.org và binaries.prisma.sh (engine migrate cho Alpine).
ARG NODE_IMAGE=node:24-alpine

FROM ${NODE_IMAGE} AS base
RUN apk add --no-cache libc6-compat openssl tzdata
ENV TZ=Asia/Ho_Chi_Minh \
    NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

# 1. Toàn bộ dependency (kể cả dev) để build
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# 2. Build: Prisma Client → Next.js standalone → worker + seed (esbuild)
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Tên đơn vị được nhúng vào giao diện lúc build
ARG NEXT_PUBLIC_ORG_NAME="Đơn vị"
ENV NEXT_PUBLIC_ORG_NAME=${NEXT_PUBLIC_ORG_NAME}
# Chỉ để bước build không báo thiếu khóa; giá trị thật đặt trong .env.production lúc chạy
ENV BETTER_AUTH_SECRET=build-time-placeholder-not-used-at-runtime-000
RUN npx prisma generate \
 && npx next build \
 && node scripts/build-worker.mjs

# 3. Dependency để chạy: chỉ production (gồm Prisma CLI cho migrate deploy)
FROM base AS prod-deps
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# 4. Image chạy: không phải root, TZ Việt Nam, file đính kèm ở /data/files
FROM base AS runner
ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    FILE_STORAGE_DIR=/data/files
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next/standalone/server.js ./server.js
COPY --from=build --chown=node:node /app/.next/standalone/.next ./.next
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json prisma.config.ts ./
COPY --chown=node:node prisma/schema.prisma ./prisma/schema.prisma
COPY --chown=node:node prisma/migrations ./prisma/migrations
COPY --chmod=755 docker/entrypoint.sh /usr/local/bin/entrypoint
RUN mkdir -p /data/files && chown node:node /data/files
USER node
EXPOSE 3000
VOLUME ["/data/files"]
ENTRYPOINT ["entrypoint"]
CMD ["web"]
