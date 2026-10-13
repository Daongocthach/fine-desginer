#!/bin/sh
# Entrypoint của container server: áp migration (chỉ thêm, không xóa dữ liệu) rồi chạy lệnh chính.
set -eu

cd /app/designer-server

if [ "${FINE_SKIP_MIGRATIONS:-false}" != "true" ]; then
  echo "[entrypoint] prisma migrate deploy"
  ./node_modules/.bin/prisma migrate deploy
fi

exec "$@"
