#!/usr/bin/env bash
# Gom moi thu git khong co (DB, uploads, storage, .env, .local, ~/.9router, memory Claude)
# vao MOT thu muc de chep sang may code moi. Dung cung scripts/setup-dev-machine.sh.
#
#   scripts/export-for-new-machine.sh [thu-muc-dich]      # mac dinh ~/Desktop/fd-transfer
#
# Thu muc dich chua secret: chi chep bang USB/AirDrop/mang noi bo, xoa sau khi dung.
set -Eeuo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SERVER_DIR="$REPO_ROOT/designer-server"
DEST="${1:-$HOME/Desktop/fd-transfer}"
export PATH="/opt/homebrew/bin:/usr/local/bin:/Applications/Docker.app/Contents/Resources/bin:$PATH"

log() { printf '\033[1;34m[export]\033[0m %s\n' "$*"; }
die() { printf '\033[1;31m[loi]\033[0m %s\n' "$*" >&2; exit 1; }

[ -f "$SERVER_DIR/.env" ] || die "Khong co designer-server/.env"
if [ -e "$DEST" ] && [ -n "$(ls -A "$DEST" 2>/dev/null)" ]; then
  die "$DEST da co du lieu. Xoa no hoac chon thu muc khac."
fi

# 1. DB + uploads + storage + secrets + ~/.9router (script san co)
"$REPO_ROOT/deploy/site/scripts/export-dev-data.sh" "$DEST"

tar_dir() { # tar_dir <ten-file> <thu-muc>
  [ -d "$2" ] || return 0
  log "Nen $2 -> $1"
  COPYFILE_DISABLE=1 tar --no-mac-metadata --no-xattrs --exclude='.DS_Store' --exclude='*.log' \
    -czf "$DEST/$1" -C "$2" .
}

# 2. Cau hinh local khong nam trong git
log "Chep designer-server/.env -> server.env"
cp "$SERVER_DIR/.env" "$DEST/server.env"
tar_dir root-local.tar.gz "$REPO_ROOT/.local"
tar_dir server-local.tar.gz "$SERVER_DIR/.local"

# 3. Memory cua Claude Code cho repo nay (ten thu muc = duong dan repo, '/' -> '-')
MEM_DIR="$HOME/.claude/projects/$(printf '%s' "$REPO_ROOT" | tr '/' '-')/memory"
tar_dir claude-memory.tar.gz "$MEM_DIR"

chmod 600 "$DEST"/*
log "XONG: $DEST ($(du -sh "$DEST" | cut -f1))"
printf 'Chep thu muc nay sang may moi (vd ~/Desktop/fd-transfer) roi chay lenh cai dat.\n'
