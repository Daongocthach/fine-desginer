#!/usr/bin/env bash
# Đóng gói FINE Designer để mang đi cài tại nhà máy KHÔNG có Internet.
# Chạy ở văn phòng (máy có Internet và Docker buildx), từ gốc repo:
#
#   deploy/site/scripts/package.sh [--version 1.4.0] [--platform linux/amd64]
#
# Kết quả: deploy/site/out/fine-designer-site-<version>-<arch>.tar.gz (+ .sha256)
# gồm images (server, web, postgres), docker-compose.yml, .env.example, scripts, docs.
# Platform phải khớp CPU máy chủ tại site (thường linux/amd64; IPC ARM: linux/arm64).
# Build khác kiến trúc máy văn phòng cần QEMU/binfmt (docker run --privileged tonistiigi/binfmt --install all).

set -Eeuo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
SITE_DIR="$REPO_ROOT/deploy/site"
PLATFORM="linux/amd64"
VERSION=""
POSTGRES_IMAGE="postgres:17-alpine"
DEV_DATA_DIR=""
CREATE_ZIP=false

while [ $# -gt 0 ]; do
  case "$1" in
    --version) VERSION="$2"; shift 2 ;;
    --platform) PLATFORM="$2"; shift 2 ;;
    --with-dev-data) DEV_DATA_DIR="$2"; shift 2 ;;
    --zip) CREATE_ZIP=true; shift 1 ;;
    -h|--help) sed -n '2,14p' "$0"; exit 0 ;;
    *) echo "Tham số không hợp lệ: $1" >&2; exit 1 ;;
  esac
done

log() { printf '\033[1;34m[package]\033[0m %s\n' "$*"; }
die() { printf '\033[1;31m[lỗi]\033[0m %s\n' "$*" >&2; exit 1; }

if ! docker buildx version >/dev/null 2>&1; then
  if [ -x "/Applications/Docker.app/Contents/Resources/bin/docker" ]; then
    export PATH="/Applications/Docker.app/Contents/Resources/bin:$PATH"
  fi
fi
command -v docker >/dev/null || die "Cần Docker"
docker buildx version >/dev/null 2>&1 || die "Cần docker buildx"

cd "$REPO_ROOT"
if [ -z "$VERSION" ]; then
  base="$(node -p "require('./designer-web/package.json').version" 2>/dev/null || echo 0.0.0)"
  sha="$(git rev-parse --short HEAD 2>/dev/null || echo nogit)"
  VERSION="${base}-$(date +%Y%m%d)-${sha}"
fi
[[ "$VERSION" =~ ^[A-Za-z0-9._-]+$ ]] || die "Version chỉ gồm chữ, số, . _ -"
if [ -n "$(git status --porcelain 2>/dev/null)" ]; then
  printf '\033[1;33m[cảnh báo]\033[0m Repo có thay đổi chưa commit; gói sẽ chứa cả các thay đổi đó.\n' >&2
fi

ARCH="${PLATFORM#linux/}"
ARCH="${ARCH//\//-}"
NAME="fine-designer-site-${VERSION}-${ARCH}"
OUT="$SITE_DIR/out"
STAGE="$OUT/$NAME"
rm -rf "$STAGE"
mkdir -p "$STAGE/images" "$STAGE/scripts" "$STAGE/docs"

log "Version $VERSION, platform $PLATFORM"
for target in server web ai-router; do
  log "Build image $target..."
  docker buildx build --platform "$PLATFORM" \
    -f "$SITE_DIR/Dockerfile" --target "$target" \
    --label "org.opencontainers.image.version=$VERSION" \
    -t "fine-designer/$target:$VERSION" --load "$REPO_ROOT"
done

log "Pull $POSTGRES_IMAGE ($PLATFORM)..."
docker pull --platform "$PLATFORM" "$POSTGRES_IMAGE"

log "Xuất images (docker save)..."
docker save --platform "$PLATFORM" -o "$STAGE/images/fine-designer-images.tar" \
  "fine-designer/server:$VERSION" "fine-designer/web:$VERSION" "fine-designer/ai-router:$VERSION" "$POSTGRES_IMAGE"

cp "$SITE_DIR/docker-compose.yml" "$SITE_DIR/.env.example" "$STAGE/"
cp "$SITE_DIR"/scripts/*.sh "$STAGE/scripts/"
rm -f "$STAGE/scripts/package.sh" "$STAGE/scripts/export-dev-data.sh" "$STAGE/scripts/publish.sh"
chmod +x "$STAGE"/scripts/*.sh

if [ -d "$SITE_DIR/windows" ]; then
  mkdir -p "$STAGE/windows"
  cp "$SITE_DIR"/windows/*.ps1 "$STAGE/windows/"
  if [ -d "$SITE_DIR/windows/bat" ]; then
    cp -r "$SITE_DIR/windows/bat" "$STAGE/windows/"
    [ -f "$SITE_DIR/windows/bat/CAI-DAT.bat" ] && cp "$SITE_DIR/windows/bat/CAI-DAT.bat" "$STAGE/"
    [ -f "$SITE_DIR/windows/bat/NANG-CAP.bat" ] && cp "$SITE_DIR/windows/bat/NANG-CAP.bat" "$STAGE/"
    cp "$SITE_DIR/windows/bat/NANG-CAP-VA-GHI-DE-DU-LIEU.bat" "$STAGE/"
    [ -f "$SITE_DIR/windows/bat/GO-CAI-DAT.bat" ] && cp "$SITE_DIR/windows/bat/GO-CAI-DAT.bat" "$STAGE/"
  fi
fi

if [ -n "$DEV_DATA_DIR" ]; then
  [ -d "$DEV_DATA_DIR" ] || die "Thư mục dev-data không tồn tại: $DEV_DATA_DIR"
  log "Chép dev data vào gói (import/)..."
  mkdir -p "$STAGE/import"
  (cd "$DEV_DATA_DIR" && cp -r . "$STAGE/import/")
fi

cp "$REPO_ROOT/docs/site-deployment.md" "$STAGE/docs/"
printf '%s\n' "$VERSION" >"$STAGE/VERSION"
cat >"$STAGE/README.txt" <<EOF
FINE Designer $VERSION ($PLATFORM) — gói cài offline cho nhà máy

Linux:
  Cài mới:     sudo ./scripts/install.sh
  Nâng cấp:    sudo ./scripts/upgrade.sh
Windows (Docker Desktop):
  Cài mới:     Bấm đúp CAI-DAT.bat
  Nâng cấp, giữ dữ liệu máy đích: Bấm đúp NANG-CAP.bat
  Nâng cấp và thay toàn bộ dữ liệu từ gói: NANG-CAP-VA-GHI-DE-DU-LIEU.bat (backup trước, gõ REPLACE)
  Gỡ cài đặt:  Bấm đúp GO-CAI-DAT.bat
Hướng dẫn:   docs/site-deployment.md
EOF

log "Tạo checksum..."
(cd "$STAGE" && find . -type f -print0 | sort -z | xargs -0 sha256sum >"$OUT/SHA256SUMS.tmp" && mv "$OUT/SHA256SUMS.tmp" SHA256SUMS)

log "Nén gói..."
if [ "$CREATE_ZIP" = true ]; then
  log "Tạo gói zip cho Windows..."
  (cd "$OUT" && zip -r -q "$NAME.zip" "$NAME")
  (cd "$OUT" && sha256sum "$NAME.zip" >"$NAME.zip.sha256")
fi

tar -czf "$OUT/$NAME.tar.gz" -C "$OUT" "$NAME"
(cd "$OUT" && sha256sum "$NAME.tar.gz" >"$NAME.tar.gz.sha256")
rm -rf "$STAGE"

log "Xong: $OUT/$NAME.tar.gz ($(du -h "$OUT/$NAME.tar.gz" | cut -f1))"
if [ "$CREATE_ZIP" = true ]; then
  log "Zip:  $OUT/$NAME.zip ($(du -h "$OUT/$NAME.zip" | cut -f1))"
fi
log "Chép file sang USB. Tại site Linux: sha256sum -c $NAME.tar.gz.sha256 && tar -xzf $NAME.tar.gz"
