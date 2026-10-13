#!/usr/bin/env bash
# Đổi IP/tên máy truy cập (ví dụ máy chủ đổi IP): cập nhật SITE_ADDRESSES, CORS_ORIGINS,
# cấp lại chứng chỉ server (giữ nguyên CA nên máy trạm không phải cài lại) và khởi động lại.
#
#   sudo /opt/fine-designer/scripts/update-addresses.sh "10.10.1.25,scada-nm1.local"
#   sudo /opt/fine-designer/scripts/update-addresses.sh          # chỉ cấp lại chứng chỉ (gia hạn)

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FINE_HOME="${FINE_HOME:-$(cd "$SCRIPT_DIR/.." && pwd)}"
# shellcheck source=common.sh
source "$SCRIPT_DIR/common.sh"

require_docker
[ -f "$FINE_HOME/.env" ] || die "Không thấy bản cài tại $FINE_HOME"

if [ -n "${1:-}" ]; then
  env_set SITE_ADDRESSES "$1"
fi
env_set CORS_ORIGINS "$(derive_cors_origins)"
generate_certs

log "Khởi động lại server và web..."
dc up -d --force-recreate server web
wait_healthy server 240 || die "Server không healthy"
wait_healthy web 60 || die "Web không healthy"
log "Địa chỉ truy cập: $(env_get CORS_ORIGINS)"
