#!/usr/bin/env bash
# Cài FineDesign lần đầu tại một nhà máy, KHÔNG cần Internet.
#
# Chạy từ thư mục gói đã giải nén (chép vào bằng USB/ổ mạng nội bộ):
#   sudo ./scripts/install.sh
#
# Biến môi trường tùy chọn (cài không hỏi):
#   FINE_HOME=/opt/fine-design   thư mục cài
#   FINE_ADMIN_USERNAME=admin      tài khoản quản trị đầu tiên
#   FINE_ADMIN_PASSWORD=...        mật khẩu (10-72 ký tự); trống thì hỏi
#   SITE_NAME, SITE_ADDRESSES, MODBUS_ALLOWED_HOSTS, OPC_UA_ALLOWED_HOSTS: ghi vào .env

PACKAGE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=common.sh
source "$PACKAGE_DIR/scripts/common.sh"

require_docker
require_cmd sha256sum "Cài coreutils."

[ -f "$PACKAGE_DIR/VERSION" ] || die "Chạy script từ thư mục gói cài (thiếu VERSION)."
VERSION="$(cat "$PACKAGE_DIR/VERSION")"

if [ -f "$FINE_HOME/.env" ]; then
  die "Đã có bản cài tại $FINE_HOME. Dùng scripts/upgrade.sh để nâng cấp."
fi

verify_package "$PACKAGE_DIR"
check_time_sync

log "Cài FineDesign $VERSION vào $FINE_HOME"
mkdir -p "$FINE_HOME/scripts" "$FINE_HOME/certs" "$FINE_HOME/backups"
chmod 700 "$FINE_HOME/certs" "$FINE_HOME/backups"
cp "$PACKAGE_DIR/docker-compose.yml" "$PACKAGE_DIR/.env.example" "$PACKAGE_DIR/VERSION" "$FINE_HOME/"
cp "$PACKAGE_DIR"/scripts/*.sh "$FINE_HOME/scripts/"
[ -d "$PACKAGE_DIR/docs" ] && cp -r "$PACKAGE_DIR/docs" "$FINE_HOME/"
chmod +x "$FINE_HOME"/scripts/*.sh

load_images "$PACKAGE_DIR"

# --- .env ------------------------------------------------------------------
install -m 600 "$FINE_HOME/.env.example" "$FINE_HOME/.env"
env_set FINE_VERSION "$VERSION"

# Không hỏi: server chấp nhận mọi Origin và mọi PLC (*). Địa chỉ truy cập = mọi IP LAN + tên máy
# + localhost (để đưa vào chứng chỉ HTTPS). Muốn cố định thì đặt sẵn biến môi trường trước khi chạy.
local_addresses() {
  local list="localhost" ip h
  h="$(hostname -s 2>/dev/null || hostname)"
  [ -n "$h" ] && list="$list,$h"
  for ip in $(hostname -I 2>/dev/null); do
    case "$ip" in
      *:*|127.*|169.254.*|172.1[6-9].*|172.2[0-9].*|172.3[0-1].*) ;;
      *) list="$list,$ip" ;;
    esac
  done
  printf '%s' "$list"
}
env_set SITE_NAME "${SITE_NAME:-$(hostname -s 2>/dev/null || echo site)}"
env_set SITE_ADDRESSES "${SITE_ADDRESSES:-$(local_addresses)}"
env_set MODBUS_ALLOWED_HOSTS "${MODBUS_ALLOWED_HOSTS:-*}"
env_set OPC_UA_ALLOWED_HOSTS "${OPC_UA_ALLOWED_HOSTS:-*}"
log "Địa chỉ truy cập (chứng chỉ HTTPS): $(env_get SITE_ADDRESSES)"
env_set CORS_ORIGINS "$(derive_cors_origins)"

IMAGE="$(server_image)"
log "Sinh secrets riêng cho site này..."
env_set POSTGRES_PASSWORD "$(in_server_image "$IMAGE" openssl rand -hex 24)"
env_set JWT_SECRET "$(in_server_image "$IMAGE" openssl rand -hex 48)"
env_set DATABASE_CONNECTIONS_ENCRYPTION_KEY "$(in_server_image "$IMAGE" openssl rand -base64 32)"

generate_certs

# --- Khởi động --------------------------------------------------------------
log "Khởi động database..."
dc up -d postgres
wait_healthy postgres 120 || die "PostgreSQL không lên. Xem: docker compose logs postgres"

# --- Tài khoản quản trị đầu tiên ------------------------------------------
FINE_ADMIN_USERNAME="${FINE_ADMIN_USERNAME:-admin}"
if [ -z "${FINE_ADMIN_PASSWORD:-}" ]; then
  [ -t 0 ] || die "Đặt FINE_ADMIN_PASSWORD khi cài không tương tác."
  while :; do
    read -r -s -p "Mật khẩu cho tài khoản quản trị '$FINE_ADMIN_USERNAME' (10-72 ký tự): " FINE_ADMIN_PASSWORD; echo
    read -r -s -p "Nhập lại: " confirm; echo
    [ "$FINE_ADMIN_PASSWORD" = "$confirm" ] && [ "${#FINE_ADMIN_PASSWORD}" -ge 10 ] && break
    warn "Mật khẩu không khớp hoặc quá ngắn, nhập lại."
  done
fi
export FINE_ADMIN_USERNAME FINE_ADMIN_PASSWORD
log "Chạy migration và tạo tài khoản quản trị..."
# -e KEY (không có giá trị) lấy từ môi trường hiện tại: mật khẩu không lộ trên dòng lệnh.
dc run --rm --no-deps -e FINE_ADMIN_USERNAME -e FINE_ADMIN_PASSWORD server node site/bootstrap-admin.cjs
unset FINE_ADMIN_PASSWORD

check_runtime_ports
log "Khởi động ứng dụng..."
dc up -d
wait_healthy server 240 || die "Server không healthy. Chạy scripts/diagnostics.sh và gửi file kết quả."
wait_healthy web 60 || die "Web (nginx) không healthy. Xem: docker compose logs web"

FIRST_ADDRESS="$(env_get CORS_ORIGINS | cut -d, -f1)"
if tls_enabled; then
  TLS_NOTE=" Chứng chỉ CA: $FINE_HOME/certs/ca.crt
   → cài vào \"Trusted Root Certification Authorities\" trên các máy trạm
     để trình duyệt không cảnh báo HTTPS."
else
  TLS_NOTE=" Chế độ HTTP (FINE_TLS=off): không cần cài chứng chỉ trên máy trạm.
 MCP:          ${FIRST_ADDRESS}/api/mcp"
fi
cat <<EOF

========================================================================
 FineDesign $VERSION đã chạy tại $FINE_HOME
 Truy cập:     $FIRST_ADDRESS
 Đăng nhập:    $FINE_ADMIN_USERNAME
$TLS_NOTE

 Việc nên làm tiếp:
   - Sao lưu .env và certs/ca.key ra nơi an toàn (mất là không khôi phục được).
   - Đặt lịch backup:  $FINE_HOME/scripts/backup.sh  (vd cron mỗi đêm)
========================================================================
EOF
