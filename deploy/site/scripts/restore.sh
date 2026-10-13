#!/usr/bin/env bash
# Khôi phục site từ một bản backup (backup.sh). GHI ĐÈ toàn bộ dữ liệu hiện tại.
#
#   sudo /opt/fine-designer/scripts/restore.sh <thư-mục-backup> [--yes]
#
# Image của phiên bản trong backup (VERSION) phải có sẵn trên máy (docker images).
# .env và chứng chỉ không bị ghi đè; bản trong backup nằm ở <backup>/env, certs.tar.gz
# để khôi phục tay khi chuyển sang máy mới.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FINE_HOME="${FINE_HOME:-$(cd "$SCRIPT_DIR/.." && pwd)}"
# shellcheck source=common.sh
source "$SCRIPT_DIR/common.sh"

BACKUP="${1:-}"
CONFIRM="${2:-}"
[ -n "$BACKUP" ] && [ -d "$BACKUP" ] || die "Cách dùng: restore.sh <thư-mục-backup> [--yes]"
BACKUP="$(cd "$BACKUP" && pwd)"
require_docker
[ -f "$FINE_HOME/.env" ] || die "Không thấy bản cài tại $FINE_HOME"
[ -f "$BACKUP/database.dump" ] || die "Backup thiếu database.dump"
(cd "$BACKUP" && sha256sum --quiet -c SHA256SUMS) || die "Checksum backup không khớp"

BACKUP_VERSION="$(cat "$BACKUP/VERSION")"
CURRENT_VERSION="$(env_get FINE_VERSION)"
docker image inspect "fine-designer/server:$BACKUP_VERSION" >/dev/null 2>&1 \
  || die "Chưa có image fine-designer/server:$BACKUP_VERSION. Nạp gói cài phiên bản $BACKUP_VERSION trước (docker load)."

if [ "$CONFIRM" != "--yes" ]; then
  [ -t 0 ] || die "Thêm --yes để chạy không tương tác."
  warn "Toàn bộ dữ liệu hiện tại (v$CURRENT_VERSION) sẽ bị thay bằng backup $(basename "$BACKUP") (v$BACKUP_VERSION)."
  read -r -p "Gõ RESTORE để tiếp tục: " answer
  [ "$answer" = "RESTORE" ] || die "Đã hủy."
fi

log "Dừng ứng dụng..."
dc stop web server >/dev/null 2>&1 || true

if [ "$BACKUP_VERSION" != "$CURRENT_VERSION" ]; then
  log "Chuyển phiên bản $CURRENT_VERSION → $BACKUP_VERSION"
  env_set FINE_VERSION "$BACKUP_VERSION"
fi

dc up -d postgres redis
wait_healthy postgres 120 || die "PostgreSQL không chạy"

log "Khôi phục database..."
dc exec -T postgres psql -U fine -d postgres -v ON_ERROR_STOP=1 -q \
  -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'fine_designer' AND pid <> pg_backend_pid();" \
  -c "DROP DATABASE IF EXISTS fine_designer;" \
  -c "CREATE DATABASE fine_designer OWNER fine;" >/dev/null
dc exec -T postgres pg_restore -U fine -d fine_designer --no-owner --exit-on-error <"$BACKUP/database.dump"

IMAGE="fine-designer/server:$BACKUP_VERSION"
for volume in uploads storage; do
  [ -f "$BACKUP/${volume}.tar.gz" ] || continue
  log "Khôi phục volume $volume..."
  docker run --rm --network none --entrypoint "" --user 0:0 \
    -v "$(volume_name "$volume"):/data" -v "$BACKUP:/backup:ro" \
    "$IMAGE" sh -eu -c "find /data -mindepth 1 -delete && tar -xzf /backup/${volume}.tar.gz -C /data && chown -R 1000:1000 /data"
done

# Phiên Redis chỉ là cache: xóa để không giữ trạng thái của dữ liệu cũ.
dc exec -T redis redis-cli FLUSHALL >/dev/null || true

log "Khởi động lại ứng dụng..."
dc up -d
wait_healthy server 240 || die "Server không healthy sau khi khôi phục. Chạy scripts/diagnostics.sh"
wait_healthy web 60 || die "Web không healthy sau khi khôi phục"
log "Đã khôi phục từ $(basename "$BACKUP")."
