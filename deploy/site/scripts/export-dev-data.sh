#!/usr/bin/env bash
# Xuat du lieu dev hien tai (database, uploads, storage, secrets) tren Mac
# de dong goi mang sang may khac (vi du Windows hoac may chu site).
#
# Cach dung (chay tu bat ky dau):
#   deploy/site/scripts/export-dev-data.sh [thu-muc-dich]
#
# Mac dinh thu muc dich la: deploy/site/out/dev-data

set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"
SERVER_DIR="$REPO_ROOT/designer-server"
SERVER_ENV="$SERVER_DIR/.env"
DEST="${1:-$REPO_ROOT/deploy/site/out/dev-data}"
# Tuy chon: file danh sach duong dan (./projects/<id>, ./releases/<id>/...) khong dua vao goi.
EXCLUDE_ARGS=()
[ -n "${FINE_EXPORT_EXCLUDE_FILE:-}" ] && EXCLUDE_ARGS=(-X "$FINE_EXPORT_EXCLUDE_FILE")

log()  { printf '\033[1;34m[export-dev]\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[canh bao]\033[0m %s\n' "$*" >&2; }
die()  { printf '\033[1;31m[loi]\033[0m %s\n' "$*" >&2; exit 1; }

[ -f "$SERVER_ENV" ] || die "Khong tim thay $SERVER_ENV. Can co file .env cua designer-server."

# Tim pg_dump tren Mac
find_pg_dump() {
  if command -v pg_dump >/dev/null 2>&1; then
    command -v pg_dump
    return 0
  fi
  local candidate
  for candidate in \
    "$(brew --prefix postgresql@18 2>/dev/null || true)/bin/pg_dump" \
    "$(brew --prefix postgresql@17 2>/dev/null || true)/bin/pg_dump" \
    "$(brew --prefix postgresql@16 2>/dev/null || true)/bin/pg_dump" \
    "$(brew --prefix postgresql 2>/dev/null || true)/bin/pg_dump" \
    "/opt/homebrew/bin/pg_dump" \
    "/usr/local/bin/pg_dump"; do
    if [ -n "$candidate" ] && [ -x "$candidate" ]; then
      printf '%s' "$candidate"
      return 0
    fi
  done
  return 1
}

PG_DUMP_BIN="$(find_pg_dump || true)"
[ -n "$PG_DUMP_BIN" ] || die "Khong tim thay pg_dump trong PATH hoac Homebrew. Vui long cai PostgreSQL (brew install postgresql@18)."

# Ham trich xuat gia tri tu .env ma khong in ra log
get_env_val() {
  local key="$1" file="$2" val
  val="$(grep -E "^${key}=" "$file" | tail -n 1 | cut -d= -f2- || true)"
  val="${val%\"}"
  val="${val#\"}"
  val="${val%\'}"
  val="${val#\'}"
  printf '%s' "$val"
}

mkdir -p "$DEST"
chmod 700 "$DEST"

log "Xuat du lieu dev sang: $DEST"

# 1. Dump database PostgreSQL
DB_URL="$(get_env_val "DATABASE_URL" "$SERVER_ENV")"
[ -n "$DB_URL" ] || die "DATABASE_URL khong ton tai trong $SERVER_ENV"
# Bo phan query param ?...
CLEAN_DB_URL="${DB_URL%%\?*}"

log "Dump database bang $PG_DUMP_BIN..."
"$PG_DUMP_BIN" -Fc --no-owner --no-acl -d "$CLEAN_DB_URL" -f "$DEST/database.dump"
[ -s "$DEST/database.dump" ] || die "Dump database that bai hoac file rong."

# 2. uploads.tar.gz tu designer-server/uploads
log "Nen uploads (uploads.tar.gz)..."
UPLOADS_DIR="$SERVER_DIR/uploads"
if [ -d "$UPLOADS_DIR" ]; then
  COPYFILE_DISABLE=1 tar --no-mac-metadata --no-xattrs --exclude='.DS_Store' ${EXCLUDE_ARGS[@]+"${EXCLUDE_ARGS[@]}"} -czf "$DEST/uploads.tar.gz" -C "$UPLOADS_DIR" .
else
  warn "Thu muc $UPLOADS_DIR khong ton tai; tao uploads.tar.gz rong."
  COPYFILE_DISABLE=1 tar --no-mac-metadata --no-xattrs -czf "$DEST/uploads.tar.gz" --files-from /dev/null
fi
[ -s "$DEST/uploads.tar.gz" ] || die "Tao uploads.tar.gz that bai."

# 3. storage.tar.gz tu designer-server/storage (BO storage/work)
log "Nen storage (bo storage/work)..."
STORAGE_DIR="$SERVER_DIR/storage"
if [ -d "$STORAGE_DIR" ]; then
  COPYFILE_DISABLE=1 tar --no-mac-metadata --no-xattrs \
    --exclude='./work' --exclude='.DS_Store' ${EXCLUDE_ARGS[@]+"${EXCLUDE_ARGS[@]}"} \
    -czf "$DEST/storage.tar.gz" -C "$STORAGE_DIR" .
else
  warn "Thu muc $STORAGE_DIR khong ton tai; tao storage.tar.gz rong."
  COPYFILE_DISABLE=1 tar --no-mac-metadata --no-xattrs -czf "$DEST/storage.tar.gz" --files-from /dev/null
fi
[ -s "$DEST/storage.tar.gz" ] || die "Tao storage.tar.gz that bai."

# 4. secrets.env: chi 2 dong JWT_SECRET va DATABASE_CONNECTIONS_ENCRYPTION_KEY
log "Sao chep secrets (JWT_SECRET, DATABASE_CONNECTIONS_ENCRYPTION_KEY)..."
rm -f "$DEST/secrets.env"
touch "$DEST/secrets.env"
JWT_SEC="$(get_env_val "JWT_SECRET" "$SERVER_ENV")"
ENC_KEY="$(get_env_val "DATABASE_CONNECTIONS_ENCRYPTION_KEY" "$SERVER_ENV")"
if [ -n "$JWT_SEC" ]; then
  printf 'JWT_SECRET="%s"\n' "$JWT_SEC" >> "$DEST/secrets.env"
fi
if [ -n "$ENC_KEY" ]; then
  printf 'DATABASE_CONNECTIONS_ENCRYPTION_KEY="%s"\n' "$ENC_KEY" >> "$DEST/secrets.env"
fi

# 4b. AI (9router): API key, model, mat khau dashboard va cau hinh ~/.9router
read_secret() {
  # read_secret <KEY> <KEY_FILE> <file mac dinh>: gia tri truc tiep, neu trong thi doc file (tuong doi tu designer-server/)
  local val file
  val="$(get_env_val "$1" "$SERVER_ENV")"
  if [ -z "$val" ]; then
    file="$(get_env_val "$2" "$SERVER_ENV")"
    file="${file:-$3}"
    if [ -n "$file" ]; then
      case "$file" in /*) ;; *) file="$SERVER_DIR/$file" ;; esac
      [ -f "$file" ] && val="$(tr -d '\r\n' < "$file")"
    fi
  fi
  printf '%s' "$val"
}
AI_KEY="$(read_secret AI_API_KEY AI_API_KEY_FILE .local/9router-api-key)"
AI_MDL="$(get_env_val "AI_MODEL" "$SERVER_ENV")"
AI_PASS="$(read_secret AI_ROUTER_PASSWORD AI_ROUTER_PASSWORD_FILE "")"
[ -n "$AI_KEY" ] && printf 'AI_API_KEY="%s"\n' "$AI_KEY" >> "$DEST/secrets.env"
[ -n "$AI_MDL" ] && printf 'AI_MODEL="%s"\n' "$AI_MDL" >> "$DEST/secrets.env"
[ -n "$AI_PASS" ] && printf 'AI_ROUTER_PASSWORD="%s"\n' "$AI_PASS" >> "$DEST/secrets.env"
if [ -d "$HOME/.9router" ]; then
  log "Nen cau hinh 9router (9router.tar.gz)..."
  COPYFILE_DISABLE=1 tar --no-mac-metadata --no-xattrs \
    --exclude='./logs' --exclude='./runtime' --exclude='.DS_Store' \
    -czf "$DEST/9router.tar.gz" -C "$HOME/.9router" .
else
  warn "Khong co ~/.9router - bo qua cau hinh AI."
fi

# 5. SHA256SUMS dinh dang sha256sum: <hash>  ./<file>
log "Tao file SHA256SUMS..."
(
  cd "$DEST"
  find . -maxdepth 1 -type f ! -name SHA256SUMS ! -name 'SHA256SUMS.*' | LC_ALL=C sort | while IFS= read -r f; do
    sha256sum "$f"
  done > SHA256SUMS.tmp
  mv SHA256SUMS.tmp SHA256SUMS
)

# 6. chmod 600 cac file
chmod 600 "$DEST"/*

log "Xuat du lieu dev hoan tat thanh cong!"
printf '\n\033[1;33m[CANH BAO]\033[0m Thu muc "%s" chua thong tin secret (JWT, ma hoa DB) va du lieu noi bo.\n' "$DEST"
printf '\033[1;33m[CANH BAO]\033[0m KHONG duoc dua thu muc nay len git hoac bat ky kenh cong khai nao!\n\n'
