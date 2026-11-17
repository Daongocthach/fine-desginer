#!/usr/bin/env bash
# Nâng cấp bản cài tại site lên phiên bản trong gói này, KHÔNG cần Internet.
#
# Chạy từ thư mục gói MỚI đã giải nén:
#   sudo ./scripts/upgrade.sh [--yes]
#
# Trình tự: kiểm tra gói → backup → nạp image mới → cập nhật compose/scripts → khởi động
# (server tự chạy migration) → kiểm tra health. Nếu lỗi: tự quay về phiên bản cũ và khôi phục
# database từ bản backup vừa tạo.

PACKAGE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=common.sh
source "$PACKAGE_DIR/scripts/common.sh"

require_docker
[ -f "$PACKAGE_DIR/VERSION" ] || die "Chạy script từ thư mục gói cài mới (thiếu VERSION)."
[ -f "$FINE_HOME/.env" ] || die "Chưa có bản cài tại $FINE_HOME. Dùng scripts/install.sh."

NEW_VERSION="$(cat "$PACKAGE_DIR/VERSION")"
OLD_VERSION="$(env_get FINE_VERSION)"
log "Nâng cấp $OLD_VERSION → $NEW_VERSION tại $FINE_HOME"

if [ "$NEW_VERSION" = "$OLD_VERSION" ]; then
  warn "Phiên bản giống bản đang chạy; tiếp tục sẽ cài lại."
fi
if [ "${1:-}" != "--yes" ] && [ -t 0 ]; then
  read -r -p "Hệ thống sẽ dừng vài phút trong lúc nâng cấp. Tiếp tục? [y/N] " answer
  [[ "$answer" =~ ^[yY]$ ]] || die "Đã hủy."
fi

verify_package "$PACKAGE_DIR"
check_time_sync

# 1. Backup bằng phiên bản đang chạy.
log "Backup trước khi nâng cấp..."
BACKUP_PATH="$("$FINE_HOME/scripts/backup.sh" | tail -n 1)"
[ -d "$BACKUP_PATH" ] || die "Backup thất bại, dừng nâng cấp (chưa thay đổi gì)."
log "Backup: $BACKUP_PATH"

# Bản cũ giữ giá trị biến nội bộ trong Redis (hash fine:iv:<datasource>), bản mới giữ trong
# PostgreSQL. Chép ra file trong backup khi Redis cũ còn chạy; nạp vào sau khi bản mới lên.
REDIS_VARIABLES="$BACKUP_PATH/internal-variables.tsv"
if dc ps --services --status running 2>/dev/null | grep -qx redis; then
  log "Chép giá trị biến nội bộ từ Redis..."
  # Mỗi dòng: <datasource id> TAB <iv|tag id> TAB <JSON>; JSON không chứa tab hay xuống dòng.
  if dc exec -T redis sh -c '
    redis-cli --scan --pattern "fine:iv:*" | while read -r key; do
      redis-cli --raw HGETALL "$key" | while read -r field && read -r value; do
        printf "%s\t%s\t%s\n" "${key#fine:iv:}" "$field" "$value"
      done
    done' >"$REDIS_VARIABLES"; then
    log "Đã chép $(wc -l <"$REDIS_VARIABLES" | tr -d ' ') giá trị biến nội bộ."
  else
    warn "Không chép được giá trị biến nội bộ từ Redis; sau nâng cấp các biến sẽ về null."
    rm -f "$REDIS_VARIABLES"
  fi
fi

# 2. Giữ bản sao file cấu hình cũ để quay lại.
ROLLBACK_DIR="$FINE_HOME/.rollback-$OLD_VERSION"
rm -rf "$ROLLBACK_DIR"
mkdir -p "$ROLLBACK_DIR"
cp -r "$FINE_HOME/docker-compose.yml" "$FINE_HOME/scripts" "$ROLLBACK_DIR/"
cp "$FINE_HOME/.env" "$ROLLBACK_DIR/env"

rollback() {
  trap - ERR
  warn "Nâng cấp lỗi — quay về $OLD_VERSION và khôi phục database từ backup."
  dc logs --tail 200 server >"$FINE_HOME/upgrade-failed-$NEW_VERSION.log" 2>&1 || true
  dc down >/dev/null 2>&1 || true
  cp "$ROLLBACK_DIR/docker-compose.yml" "$FINE_HOME/docker-compose.yml"
  rm -rf "$FINE_HOME/scripts" && cp -r "$ROLLBACK_DIR/scripts" "$FINE_HOME/scripts"
  install -m 600 "$ROLLBACK_DIR/env" "$FINE_HOME/.env"
  "$FINE_HOME/scripts/restore.sh" "$BACKUP_PATH" --yes
  die "Đã quay về $OLD_VERSION. Log lỗi: $FINE_HOME/upgrade-failed-$NEW_VERSION.log"
}

# 3. Nạp image và cập nhật file của bản cài (giữ .env, certs, backups).
load_images "$PACKAGE_DIR"
cp "$PACKAGE_DIR/docker-compose.yml" "$PACKAGE_DIR/.env.example" "$PACKAGE_DIR/VERSION" "$FINE_HOME/"
cp "$PACKAGE_DIR"/scripts/*.sh "$FINE_HOME/scripts/"
chmod +x "$FINE_HOME"/scripts/*.sh
[ -d "$PACKAGE_DIR/docs" ] && rm -rf "$FINE_HOME/docs" && cp -r "$PACKAGE_DIR/docs" "$FINE_HOME/"

# Biến mới trong .env.example mà .env cũ chưa có: thêm với giá trị mặc định.
while IFS= read -r line; do
  key="${line%%=*}"
  grep -q "^${key}=" "$FINE_HOME/.env" || { echo "$line" >>"$FINE_HOME/.env"; log "Thêm biến mới vào .env: $key"; }
done < <(grep -E '^[A-Z_][A-Z0-9_]*=' "$PACKAGE_DIR/.env.example")
env_set FINE_VERSION "$NEW_VERSION"
# Địa chỉ truy cập theo FINE_TLS hiện tại (bản cũ chưa có FINE_TLS → HTTP).
env_set CORS_ORIGINS "$(derive_cors_origins)"
[ -f "$FINE_HOME/certs/server.crt" ] || generate_certs

# 4. Khởi động phiên bản mới (migration chạy trong entrypoint của server).
trap rollback ERR
check_runtime_ports
dc up -d --remove-orphans
wait_healthy server 300
wait_healthy web 60
trap - ERR

# Nạp giá trị biến nội bộ đã chép từ Redis (bảng internal_variable_values do migration tạo).
# Lỗi ở bước này không quay lại phiên bản cũ: file vẫn nằm trong backup để nạp lại.
if [ -s "$REDIS_VARIABLES" ]; then
  log "Nạp giá trị biến nội bộ vào PostgreSQL..."
  if {
    echo "CREATE TEMP TABLE iv_import (datasource_id text, field text, raw text);"
    # CSV với ký tự quote không xuất hiện trong dữ liệu: đọc nguyên dòng, giữ dấu \ của JSON.
    echo "COPY iv_import FROM STDIN WITH (FORMAT csv, DELIMITER E'\t', QUOTE E'\x01');"
    cat "$REDIS_VARIABLES"
    echo '\.'
    cat <<'SQL'
INSERT INTO internal_variable_values (tag_id, datasource_id, value, quality, value_timestamp, updated_at)
SELECT t.id, t.datasource_id, NULLIF(j -> 'value', 'null'::jsonb),
       COALESCE(j ->> 'quality', 'Good'),
       CASE WHEN pg_input_is_valid(j ->> 'timestamp', 'timestamptz')
            THEN (j ->> 'timestamp')::timestamptz ELSE now() END,
       CASE WHEN jsonb_typeof(j -> 'readAt') = 'number'
            THEN to_timestamp((j ->> 'readAt')::double precision / 1000) ELSE now() END
FROM (
  SELECT substr(field, 4) AS tag_id, raw::jsonb AS j
  FROM iv_import
  WHERE field LIKE 'iv|%' AND pg_input_is_valid(raw, 'jsonb')
) i
JOIN tags t ON t.id::text = i.tag_id
ON CONFLICT (tag_id) DO NOTHING;
SQL
  } | dc exec -T postgres psql -U fine -d fine_design -v ON_ERROR_STOP=1 -q; then
    log "Đã nạp giá trị biến nội bộ."
  else
    warn "Không nạp được giá trị biến nội bộ. File: $REDIS_VARIABLES"
  fi
fi

log "Đã nâng cấp lên $NEW_VERSION. Backup trước nâng cấp: $BACKUP_PATH"
log "Kiểm tra nhanh: đăng nhập, mở một dự án, xem runtime và giá trị tag."
log "Image cũ vẫn giữ để có thể quay lại; dọn khi đã ổn định: docker image rm fine-design/server:$OLD_VERSION fine-design/web:$OLD_VERSION"
