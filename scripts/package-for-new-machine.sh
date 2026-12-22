#!/usr/bin/env bash
# Dong goi MOT file zip de dung may code moi: source (kem .git), du lieu dev, script cai.
#
#   scripts/package-for-new-machine.sh            # -> ~/Desktop/FineDesign-may-moi.zip
#
# Tren may moi: giai nen zip, cd toi thu muc muon dat code, roi
#   bash ~/Desktop/FineDesign-may-moi/CAI-DAT.sh
# File zip chua secret: chi chep bang USB/AirDrop, xoa sau khi cai xong.
set -Eeuo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
NAME="FineDesign-may-moi"
OUT_DIR="$HOME/Desktop"
STAGE="$(mktemp -d)/$NAME"
ZIP="$OUT_DIR/$NAME.zip"

log() { printf '\033[1;34m[dong-goi]\033[0m %s\n' "$*"; }
trap 'rm -rf "$(dirname "$STAGE")"' EXIT

mkdir -p "$STAGE"
log "Xuat du lieu (DB, uploads, storage, .env, .local, 9router, memory Claude)"
"$REPO_ROOT/scripts/export-for-new-machine.sh" "$STAGE/du-lieu"

log "Nen source (bo node_modules, build, cache, du lieu da xuat)"
REPO_NAME="$(basename "$REPO_ROOT")"
COPYFILE_DISABLE=1 tar --no-mac-metadata --no-xattrs -czf "$STAGE/source.tar.gz" \
  -C "$(dirname "$REPO_ROOT")" \
  --exclude='node_modules' --exclude='dist' --exclude='dist-runtime' --exclude='.cad-venv' \
  --exclude='coverage' --exclude='*.log' --exclude='.DS_Store' --exclude='tsconfig.tsbuildinfo' \
  --exclude="$REPO_NAME/deploy/site/out" --exclude="$REPO_NAME/deploy/native/out" \
  --exclude="$REPO_NAME/deploy/native/cache" --exclude="$REPO_NAME/.claude/worktrees" \
  --exclude="$REPO_NAME/designer-server/uploads" --exclude="$REPO_NAME/designer-server/storage" \
  --exclude="$REPO_NAME/designer-server/logs" \
  "$REPO_NAME"

cat > "$STAGE/CAI-DAT.sh" <<'EOF'
#!/usr/bin/env bash
# Cai FineDesign vao THU MUC DANG DUNG (hoac thu muc truyen vao):
#   cd /noi/muon/dat/code && bash ~/Desktop/FineDesign-may-moi/CAI-DAT.sh
#   bash ~/Desktop/FineDesign-may-moi/CAI-DAT.sh /noi/muon/dat/code
# Code duoc giai nen thang vao thu muc do (khong long them thu muc con).
set -Eeuo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET="${1:-$PWD}"
# Dang dung trong chinh thu muc goi cai dat -> hoi cho chac
if [ -z "${1:-}" ] && [ "$(cd "$TARGET" 2>/dev/null && pwd)" = "$HERE" ]; then
  read -r -p "Cai code vao thu muc nao? (keo tha thu muc vao day roi Enter): " TARGET
  TARGET="${TARGET%/}"; TARGET="${TARGET//\\ / }"; TARGET="${TARGET#\'}"; TARGET="${TARGET%\'}"
fi
[ -n "$TARGET" ] || { echo "Chua chon thu muc."; exit 1; }
mkdir -p "$TARGET"
TARGET="$(cd "$TARGET" && pwd)"
if [ -n "$(ls -A "$TARGET" | grep -v '^\.DS_Store$' || true)" ]; then
  echo "Thu muc $TARGET dang co file. Hay dung thu muc trong (vd tao moi: mkdir ten-moi && cd ten-moi)."
  exit 1
fi
echo "Giai nen code vao $TARGET ..."
tar -xzf "$HERE/source.tar.gz" -C "$TARGET" --strip-components=1
xattr -dr com.apple.quarantine "$TARGET" 2>/dev/null || true
exec bash "$TARGET/scripts/setup-dev-machine.sh" "$HERE/du-lieu"
EOF
chmod +x "$STAGE/CAI-DAT.sh"

log "Tao file zip"
rm -f "$ZIP"
ditto -c -k --keepParent "$STAGE" "$ZIP"
log "XONG: $ZIP ($(du -h "$ZIP" | cut -f1))"
printf 'May moi: giai nen, cd toi thu muc TRONG muon dat code, chay: bash ~/Desktop/%s/CAI-DAT.sh\n' "$NAME"
