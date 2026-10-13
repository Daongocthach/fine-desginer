#!/usr/bin/env bash
# Sao lưu toàn bộ dữ liệu của site: database, ảnh upload, release đã build, .env, chứng chỉ.
#
#   sudo /opt/fine-designer/scripts/backup.sh [thư-mục-đích]
#
# Chạy được khi hệ thống đang hoạt động (pg_dump nhất quán). Nên đặt cron mỗi đêm, ví dụ:
#   15 2 * * * root /opt/fine-designer/scripts/backup.sh >> /var/log/fine-backup.log 2>&1
# In ra đường dẫn bản backup ở dòng cuối (upgrade.sh dùng).

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FINE_HOME="${FINE_HOME:-$(cd "$SCRIPT_DIR/.." && pwd)}"
# shellcheck source=common.sh
source "$SCRIPT_DIR/common.sh"

require_docker
[ -f "$FINE_HOME/.env" ] || die "Không thấy bản cài tại $FINE_HOME"

BACKUP_ROOT="${1:-$(env_get BACKUP_DIR)}"
BACKUP_ROOT="${BACKUP_ROOT:-./backups}"
case "$BACKUP_ROOT" in /*) ;; *) BACKUP_ROOT="$FINE_HOME/${BACKUP_ROOT#./}" ;; esac
KEEP="$(env_get BACKUP_KEEP)"; KEEP="${KEEP:-14}"
SITE="$(env_get SITE_NAME)"
VERSION="$(env_get FINE_VERSION)"
STAMP="$(date +%Y%m%d-%H%M%S)"
DEST="$BACKUP_ROOT/${SITE:-site}-${STAMP}-v${VERSION}"

mkdir -p "$DEST"
chmod 700 "$BACKUP_ROOT" "$DEST"
log "Backup → $DEST"

dc ps --status running -q postgres | grep -q . || dc up -d postgres
wait_healthy postgres 120 || die "PostgreSQL không chạy"

log "Dump database..."
dc exec -T postgres pg_dump -U fine -d fine_designer -Fc >"$DEST/database.dump"
[ -s "$DEST/database.dump" ] || die "Dump database rỗng"

IMAGE="$(server_image)"
for volume in uploads storage; do
  log "Nén volume $volume..."
  docker run --rm --network none --entrypoint "" --user 0:0 \
    -v "$(volume_name "$volume"):/data:ro" -v "$DEST:/backup" \
    "$IMAGE" tar -czf "/backup/${volume}.tar.gz" -C /data .
done

cp "$FINE_HOME/.env" "$DEST/env"
chmod 600 "$DEST/env"
[ -d "$FINE_HOME/certs" ] && tar -czf "$DEST/certs.tar.gz" -C "$FINE_HOME" certs
printf '%s\n' "$VERSION" >"$DEST/VERSION"
(cd "$DEST" && sha256sum database.dump ./*.tar.gz env VERSION >SHA256SUMS)

# Giữ lại KEEP bản mới nhất.
mapfile -t old < <(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -name "${SITE:-site}-*" | sort -r | tail -n +"$((KEEP + 1))")
for dir in "${old[@]}"; do
  log "Xóa backup cũ: $dir"
  rm -rf -- "$dir"
done

log "Hoàn tất ($(du -sh "$DEST" | cut -f1)). Chép thư mục này ra ổ khác/USB định kỳ."
echo "$DEST"
