#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${FINE_APP_DIR:-/opt/fine-design}"
DATA_DIR="${FINE_DATA_DIR:-/var/lib/fine-design}"
UPDATE_MANIFEST_URL_DEFAULT="${UPDATE_MANIFEST_URL:-http://192.168.8.67/fine-design/versions.json}"
STAGE_DIR="$(cd "$(dirname "$0")/.." && pwd)"
VERSION="$(cat "$STAGE_DIR/VERSION")"

if [ "$(id -u)" -ne 0 ]; then
  echo "Vui lòng chạy với quyền root: sudo $0" >&2
  exit 1
fi

echo "=== FineDesign Native Installer v${VERSION} (Linux) ==="

mkdir -p "$DATA_DIR"/{logs,pgdata,uploads,storage/releases,storage/runtime,storage/work,backups,9router}
ENV_FILE="$DATA_DIR/.env"

# Ensure system user for running services
if ! id -u finedesign >/dev/null 2>&1; then
  useradd --system --home-dir "$DATA_DIR" --shell /usr/sbin/nologin finedesign
fi

# Ensure nginx and postgresql binaries exist (install via apt/dnf if missing and online)
if ! command -v nginx >/dev/null 2>&1 || ! command -v psql >/dev/null 2>&1; then
  if command -v apt-get >/dev/null 2>&1; then
    echo "Đang cài đặt PostgreSQL và Nginx..."
    apt-get update -qq
    DEBIAN_FRONTEND=noninteractive apt-get install -y -qq postgresql nginx curl
  elif command -v dnf >/dev/null 2>&1; then
    dnf install -y -q postgresql-server nginx curl
  else
    echo "Thiếu postgresql hoặc nginx. Vui lòng cài đặt trước rồi chạy lại." >&2
    exit 1
  fi
fi

# Stop existing web/server/ai-router (keep PG running for backup if upgrading)
systemctl stop fine-design-web fine-design-server fine-design-ai-router 2>/dev/null || true

# Helper to read/write .env
get_env() {
  local key="$1" default="$2"
  if [ -f "$ENV_FILE" ]; then
    local val
    val="$(grep -E "^${key}=" "$ENV_FILE" | tail -n1 | cut -d'=' -f2- | tr -d '"' || true)"
    if [ -n "$val" ]; then echo "$val"; return; fi
  fi
  echo "$default"
}

set_env() {
  local key="$1" val="$2"
  touch "$ENV_FILE"
  if grep -qE "^${key}=" "$ENV_FILE"; then
    sed -i.bak "s|^${key}=.*|${key}=\"${val}\"|" "$ENV_FILE"
    rm -f "${ENV_FILE}.bak"
  else
    echo "${key}=\"${val}\"" >> "$ENV_FILE"
  fi
}

PG_PORT="$(get_env PG_PORT 5439)"
PG_USER="$(get_env PG_USER finedesign)"
PG_DB="$(get_env PG_DB fine_design)"
PG_PASS="$(get_env PG_PASSWORD "$(openssl rand -hex 16)")"
JWT_SECRET="$(get_env JWT_SECRET "$(openssl rand -hex 32)")"
ENC_KEY="$(get_env DATABASE_CONNECTIONS_ENCRYPTION_KEY "$(openssl rand -base64 32)")"
HTTP_PORT="$(get_env HTTP_PORT 18080)"
API_PORT="$(get_env PORT 3000)"
AI_PORT="$(get_env AI_ROUTER_PORT 20128)"
RUNTIME_FIRST="$(get_env RUNTIME_PORT_FIRST 9001)"
RUNTIME_LAST="$(get_env RUNTIME_PORT_LAST 9050)"
MANIFEST_URL="$(get_env UPDATE_MANIFEST_URL "$UPDATE_MANIFEST_URL_DEFAULT")"
DB_URL="postgresql://${PG_USER}:${PG_PASS}@127.0.0.1:${PG_PORT}/${PG_DB}"

PG_BIN_DIR="$(dirname "$(find /usr/lib/postgresql /usr/bin -name initdb 2>/dev/null | sort -V | tail -n1)")"

# Auto-backup if upgrading existing DB
if systemctl is-active --quiet fine-design-pg 2>/dev/null && [ -f "$DATA_DIR/pgdata/PG_VERSION" ]; then
  BK_DIR="$DATA_DIR/backups/pre-upgrade-$(date +%Y%m%d-%H%M%S)"
  mkdir -p "$BK_DIR"
  echo "Sao lưu cơ sở dữ liệu vào $BK_DIR..."
  PGPASSWORD="$PG_PASS" "$PG_BIN_DIR/pg_dump" -h 127.0.0.1 -p "$PG_PORT" -U "$PG_USER" -d "$PG_DB" -F c -f "$BK_DIR/database.dump"
  cp "$ENV_FILE" "$BK_DIR/.env"
fi

systemctl stop fine-design-pg 2>/dev/null || true

# Deploy App directory cleanly (keep Data untouched)
rm -rf "${APP_DIR}.new"
mkdir -p "${APP_DIR}.new"
cp -a "$STAGE_DIR"/* "${APP_DIR}.new/"
rm -rf "${APP_DIR}.prev"
[ -d "$APP_DIR" ] && mv "$APP_DIR" "${APP_DIR}.prev"
mv "${APP_DIR}.new" "$APP_DIR"
rm -rf "${APP_DIR}.prev"

CAD_PY=""
[ -x "$APP_DIR/runtime/cad-venv/bin/python" ] && CAD_PY="$APP_DIR/runtime/cad-venv/bin/python"

# Write .env
set_env NODE_ENV production
set_env APP_VERSION "$VERSION"
set_env UPDATE_MANIFEST_URL "$MANIFEST_URL"
set_env PORT "$API_PORT"
set_env HTTP_PORT "$HTTP_PORT"
set_env PG_PORT "$PG_PORT"
set_env PG_USER "$PG_USER"
set_env PG_DB "$PG_DB"
set_env PG_PASSWORD "$PG_PASS"
set_env DATABASE_URL "$DB_URL"
set_env JWT_SECRET "$JWT_SECRET"
set_env DATABASE_CONNECTIONS_ENCRYPTION_KEY "$ENC_KEY"
set_env COOKIE_SECURE auto
set_env TRUST_PROXY 1
set_env UPLOAD_DIR "$DATA_DIR/uploads"
set_env RELEASE_STORAGE_DIR "$DATA_DIR/storage/releases"
set_env RUNTIME_DATA_DIR "$DATA_DIR/storage/runtime"
set_env RELEASE_WORK_DIR "$DATA_DIR/storage/work"
set_env RUNTIME_TEMPLATE_DIR "$APP_DIR/web/dist-runtime"
set_env CAD_CONVERTER_PYTHON "$CAD_PY"
set_env AI_ROUTER_PORT "$AI_PORT"
set_env AI_BASE_URL "http://127.0.0.1:${AI_PORT}/v1"
set_env RUNTIME_PORT_FIRST "$RUNTIME_FIRST"
set_env RUNTIME_PORT_LAST "$RUNTIME_LAST"
set_env CHECKPOINT_DISABLE 1
set_env PRISMA_HIDE_UPDATE_MESSAGE 1

chown -R finedesign:finedesign "$DATA_DIR"
chmod 600 "$ENV_FILE"

# Initialize PostgreSQL cluster in DATA_DIR/pgdata if fresh
if [ ! -f "$DATA_DIR/pgdata/PG_VERSION" ]; then
  PW_TMP="$(mktemp)"
  printf '%s' "$PG_PASS" > "$PW_TMP"
  chown finedesign:finedesign "$PW_TMP"
  su -s /bin/sh finedesign -c "\"$PG_BIN_DIR/initdb\" -D \"$DATA_DIR/pgdata\" -U \"$PG_USER\" --pwfile=\"$PW_TMP\" -E UTF8 --locale=C -A scram-sha-256"
  rm -f "$PW_TMP"
  printf "\nlisten_addresses = '127.0.0.1'\nport = %s\nunix_socket_directories = '/tmp'\n" "$PG_PORT" >> "$DATA_DIR/pgdata/postgresql.conf"
fi

# Systemd unit: PostgreSQL
cat > /etc/systemd/system/fine-design-pg.service <<EOF
[Unit]
Description=FineDesign PostgreSQL
After=network.target

[Service]
Type=simple
User=finedesign
ExecStart=${PG_BIN_DIR}/postgres -D ${DATA_DIR}/pgdata -p ${PG_PORT}
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

# Systemd unit: 9Router AI Gateway
cat > /etc/systemd/system/fine-design-ai-router.service <<EOF
[Unit]
Description=FineDesign AI Router (9Router)
After=network.target

[Service]
Type=simple
User=finedesign
Environment=HOME=${DATA_DIR}/9router
WorkingDirectory=${DATA_DIR}/9router
ExecStart=${APP_DIR}/runtime/node/bin/node ${APP_DIR}/runtime/ai-router/node_modules/9router/cli.js -n --skip-update -p ${AI_PORT} -H 127.0.0.1 -l
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

# Systemd unit: NestJS API Server
cat > /etc/systemd/system/fine-design-server.service <<EOF
[Unit]
Description=FineDesign API Server
After=fine-design-pg.service
Requires=fine-design-pg.service

[Service]
Type=simple
User=finedesign
WorkingDirectory=${APP_DIR}/server
EnvironmentFile=${ENV_FILE}
ExecStart=${APP_DIR}/runtime/node/bin/node dist/main.js
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

# Render nginx.conf
MIME_TYPES="/etc/nginx/mime.types"
"$APP_DIR/runtime/node/bin/node" "$APP_DIR/scripts/render-nginx-conf.mjs" \
  --output "$DATA_DIR/nginx.conf" \
  --web-root "$APP_DIR/web/dist" \
  --data-dir "$DATA_DIR" \
  --mime-types "$MIME_TYPES" \
  --http-port "$HTTP_PORT" \
  --api-port "$API_PORT" \
  --runtime-first "$RUNTIME_FIRST" \
  --runtime-last "$RUNTIME_LAST"

# Systemd unit: Nginx Web Gateway
cat > /etc/systemd/system/fine-design-web.service <<EOF
[Unit]
Description=FineDesign Web Gateway (Nginx)
After=fine-design-server.service
Requires=fine-design-server.service

[Service]
Type=simple
ExecStart=/usr/sbin/nginx -c ${DATA_DIR}/nginx.conf -g "daemon off;"
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable fine-design-pg fine-design-ai-router fine-design-server fine-design-web
systemctl start fine-design-pg

# Wait for PostgreSQL
for i in $(seq 1 30); do
  if "$PG_BIN_DIR/pg_isready" -h 127.0.0.1 -p "$PG_PORT" -U "$PG_USER" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

# Ensure database exists
if [ "$(PGPASSWORD="$PG_PASS" "$PG_BIN_DIR/psql" -h 127.0.0.1 -p "$PG_PORT" -U "$PG_USER" -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$PG_DB'")" != "1" ]; then
  PGPASSWORD="$PG_PASS" "$PG_BIN_DIR/createdb" -h 127.0.0.1 -p "$PG_PORT" -U "$PG_USER" "$PG_DB"
fi

# Run Prisma migrations + bootstrap admin
set -a; source "$ENV_FILE"; set +a
(cd "$APP_DIR/server" && "$APP_DIR/runtime/node/bin/node" ./node_modules/prisma/build/index.js migrate deploy)
if [ -f "$APP_DIR/scripts/bootstrap-admin.cjs" ]; then
  (cd "$APP_DIR/server" && "$APP_DIR/runtime/node/bin/node" "$APP_DIR/scripts/bootstrap-admin.cjs")
fi

systemctl start fine-design-ai-router fine-design-server fine-design-web

# Wait for healthcheck
for i in $(seq 1 45); do
  if curl -fsS "http://127.0.0.1:${HTTP_PORT}/api/health/ready" >/dev/null 2>&1; then
    IP_ADDR="$(hostname -I 2>/dev/null | awk '{print $1}' || echo 'localhost')"
    echo ""
    echo "=== Cài đặt FineDesign v${VERSION} thành công! ==="
    echo "Truy cập: http://${IP_ADDR}:${HTTP_PORT}"
    echo "AI Router: http://127.0.0.1:${AI_PORT}"
    exit 0
  fi
  sleep 2
done

echo "Lỗi: FineDesign không vượt qua kiểm tra sức khỏe. Xem: journalctl -u fine-design-server -n 100" >&2
exit 1
