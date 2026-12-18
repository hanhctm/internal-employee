#!/bin/sh
# Lệnh của image Internal Employee:
#   web               → prisma migrate deploy rồi chạy Next.js (server.js, cổng $PORT)
#   worker            → tiến trình job nền (= npm run worker:prod)
#   seed [--test]     → danh mục, ca mặc định, quy tắc, mẫu email, ADMIN đầu tiên (SEED_ADMIN_EMAIL/PASSWORD)
#   migrate           → chỉ chạy prisma migrate deploy
#   <lệnh khác>       → chạy nguyên văn (vd. sh)
set -e
cd "${APP_DIR:-/app}"
case "$1" in
  web)
    node node_modules/prisma/build/index.js migrate deploy
    exec node server.js
    ;;
  worker)
    exec node --enable-source-maps dist/worker/index.js
    ;;
  seed)
    shift
    exec node --enable-source-maps dist/seed.js "$@"
    ;;
  migrate)
    exec node node_modules/prisma/build/index.js migrate deploy
    ;;
  *)
    exec "$@"
    ;;
esac
