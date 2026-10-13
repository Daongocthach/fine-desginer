#!/usr/bin/env bash
# Đóng gói FINE Designer để mang đi cài tại nhà máy KHÔNG có Internet.
# Chạy ở văn phòng (máy có Internet và Docker buildx), từ gốc repo:
#
#   deploy/site/scripts/package.sh [--version 1.4.0] [--platform linux/amd64]
#
# Kết quả: deploy/site/out/fine-designer-site-<version>-<arch>.tar.gz (+ .sha256)
# gồm images (server, web, postgres, redis), docker-compose.yml, .env.example, scripts, docs.
# Platform phải khớp CPU máy chủ tại site (thường linux/amd64; IPC ARM: linux/arm64).
# Build khác kiến trúc máy văn phòng cần QEMU/binfmt (docker run --privileged tonistiigi/binfmt --install all).

set -Eeuo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
SITE_DIR="$REPO_ROOT/deploy/site"
PLATFORM="linux/amd64"
VERSION=""
POSTGRES_IMAGE="postgres:17-alpine"
REDIS_IMAGE="redis:7-alpine"

while [ $# -gt 0 ]; do
  case "$1" in
    --version) VERSION="$2"; shift 2 ;;
    --platform) PLATFORM="$2"; shift 2 ;;
    -h|--help) sed -n '2,12p' "$0"; exit 0 ;;
    *) echo "Tham số không hợp lệ: $1" >&2; exit 1 ;;
  esac
done

log() { printf '\033[1;34m[package]\033[0m %s\n' "$*"; }
die() { printf '\033[1;31m[lỗi]\033[0m %s\n' "$*" >&2; exit 1; }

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
for target in server web; do
  log "Build image $target..."
  docker buildx build --platform "$PLATFORM" \
    -f "$SITE_DIR/Dockerfile" --target "$target" \
    --label "org.opencontainers.image.version=$VERSION" \
    -t "fine-designer/$target:$VERSION" --load "$REPO_ROOT"
done

for image in "$POSTGRES_IMAGE" "$REDIS_IMAGE"; do
  log "Pull $image ($PLATFORM)..."
  docker pull --platform "$PLATFORM" "$image"
done

log "Xuất images (docker save)..."
docker save -o "$STAGE/images/fine-designer-images.tar" \
  "fine-designer/server:$VERSION" "fine-designer/web:$VERSION" "$POSTGRES_IMAGE" "$REDIS_IMAGE"

cp "$SITE_DIR/docker-compose.yml" "$SITE_DIR/.env.example" "$STAGE/"
cp "$SITE_DIR"/scripts/*.sh "$STAGE/scripts/"
rm -f "$STAGE/scripts/package.sh"
chmod +x "$STAGE"/scripts/*.sh
cp "$REPO_ROOT/docs/site-deployment.md" "$STAGE/docs/"
printf '%s\n' "$VERSION" >"$STAGE/VERSION"
cat >"$STAGE/README.txt" <<EOF
FINE Designer $VERSION ($PLATFORM) — gói cài offline cho nhà máy

Cài mới:     sudo ./scripts/install.sh
Nâng cấp:    sudo ./scripts/upgrade.sh
Hướng dẫn:   docs/site-deployment.md
EOF

log "Tạo checksum..."
(cd "$STAGE" && find . -type f -print0 | sort -z | xargs -0 sha256sum >"$OUT/SHA256SUMS.tmp" && mv "$OUT/SHA256SUMS.tmp" SHA256SUMS)

log "Nén gói..."
tar -czf "$OUT/$NAME.tar.gz" -C "$OUT" "$NAME"
(cd "$OUT" && sha256sum "$NAME.tar.gz" >"$NAME.tar.gz.sha256")
rm -rf "$STAGE"

log "Xong: $OUT/$NAME.tar.gz ($(du -h "$OUT/$NAME.tar.gz" | cut -f1))"
log "Chép cả file .tar.gz và .sha256 sang USB. Tại site: sha256sum -c $NAME.tar.gz.sha256 && tar -xzf $NAME.tar.gz"
