#!/usr/bin/env bash
# Cài FINE Designer lần đầu tại một nhà máy, KHÔNG cần Internet.
#
# Chạy từ thư mục gói đã giải nén (chép vào bằng USB/ổ mạng nội bộ):
#   sudo ./scripts/install.sh
#
# Biến môi trường tùy chọn (cài không hỏi):
#   FINE_HOME=/opt/fine-designer   thư mục cài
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

log "Cài FINE Designer $VERSION vào $FINE_HOME"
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

ask() {
  # ask <KEY> <câu hỏi>: lấy từ biến môi trường, nếu không có thì hỏi (Enter = giữ mặc định).
  local key="$1" question="$2" current value
  current="$(env_get "$key")"
  value="${!key:-}"
  if [ -z "$value" ] && [ -t 0 ]; then
    read -r -p "$question [$current]: " value
  fi
  env_set "$key" "${value:-$current}"
}

ask SITE_NAME "Tên nhà máy (không dấu, vd nha-may-1)"
ask SITE_ADDRESSES "IP/tên máy người dùng truy cập, cách nhau dấu phẩy"
ask MODBUS_ALLOWED_HOSTS "Dải IP PLC Modbus được phép (IP hoặc CIDR)"
ask OPC_UA_ALLOWED_HOSTS "OPC UA server được phép (IP/tên máy)"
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
cat <<EOF

========================================================================
 FINE Designer $VERSION đã chạy tại $FINE_HOME
 Truy cập:     $FIRST_ADDRESS
 Đăng nhập:    $FINE_ADMIN_USERNAME
 Chứng chỉ CA: $FINE_HOME/certs/ca.crt
   → cài vào "Trusted Root Certification Authorities" trên các máy trạm
     để trình duyệt không cảnh báo HTTPS.

 Việc nên làm tiếp:
   - Sao lưu .env và certs/ca.key ra nơi an toàn (mất là không khôi phục được).
   - Đặt lịch backup:  $FINE_HOME/scripts/backup.sh  (vd cron mỗi đêm)
========================================================================
EOF
