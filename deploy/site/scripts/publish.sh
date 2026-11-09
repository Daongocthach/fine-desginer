#!/usr/bin/env bash
# Phát hành Docker images của FINE Designer lên registry (mặc định ghcr.io/daongocthach).
# Chạy ở máy Mac văn phòng từ gốc repo:
#
#   deploy/site/scripts/publish.sh [--registry ghcr.io/daongocthach] [--version 1.4.0] [--platform linux/amd64]
#
# Luôn build từ commit HEAD trong git worktree tạm để tránh lọt mã chưa commit vào image.

set -Eeuo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
REGISTRY="ghcr.io/daongocthach"
PLATFORM="linux/amd64"
VERSION=""

while [ $# -gt 0 ]; do
  case "$1" in
    --registry) REGISTRY="$2"; shift 2 ;;
    --registry=*) REGISTRY="${1#*=}"; shift 1 ;;
    --version) VERSION="$2"; shift 2 ;;
    --version=*) VERSION="${1#*=}"; shift 1 ;;
    --platform) PLATFORM="$2"; shift 2 ;;
    --platform=*) PLATFORM="${1#*=}"; shift 1 ;;
    -h|--help) sed -n '2,9p' "$0"; exit 0 ;;
    *) echo "Tham số không hợp lệ: $1" >&2; exit 1 ;;
  esac
done

log() { printf '\033[1;34m[publish]\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[cảnh báo]\033[0m %s\n' "$*" >&2; }
die() { printf '\033[1;31m[lỗi]\033[0m %s\n' "$*" >&2; exit 1; }

# Fallback PATH cho Docker Desktop buildx
if ! docker buildx version >/dev/null 2>&1; then
  if [ -x "/Applications/Docker.app/Contents/Resources/bin/docker" ]; then
    export PATH="/Applications/Docker.app/Contents/Resources/bin:$PATH"
  fi
fi
command -v docker >/dev/null || die "Cần Docker"
docker buildx version >/dev/null 2>&1 || die "Cần docker buildx"

cd "$REPO_ROOT"
command -v git >/dev/null || die "Cần git"
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || die "Phải chạy trong git repository"

if [ -n "$(git status --porcelain 2>/dev/null)" ]; then
  warn "Repo có thay đổi chưa commit; chúng sẽ KHÔNG có trong bản phát hành (chỉ build từ commit HEAD)."
fi

# Tính VERSION giống package.sh
if [ -z "$VERSION" ]; then
  base="$(node -p "require('./designer-web/package.json').version" 2>/dev/null || echo 0.0.0)"
  sha="$(git rev-parse --short HEAD 2>/dev/null || echo nogit)"
  VERSION="${base}-$(date +%Y%m%d)-${sha}"
fi
[[ "$VERSION" =~ ^[A-Za-z0-9._-]+$ ]] || die "Version chỉ gồm chữ, số, . _ -"

REG_HOST="${REGISTRY%%/*}"

print_login_guide() {
  cat >&2 <<EOF

Vui lòng đăng nhập registry $REG_HOST bằng lệnh:
  docker login $REG_HOST -u <tài khoản>
(Password = token có quyền ghi: GitHub write:packages, GitLab write_registry)
EOF
}

# Kiểm tra quyền truy cập registry
log "Kiểm tra quyền truy cập registry $REGISTRY..."
inspect_out="$(docker buildx imagetools inspect "$REGISTRY/fine-designer-server:latest" 2>&1 || true)"
if echo "$inspect_out" | grep -Ei "failed to authorize|unauthorized|denied|403 forbidden|401 unauthorized" >/dev/null 2>&1; then
  warn "Chưa đăng nhập hoặc token không có quyền truy cập $REGISTRY."
  print_login_guide
  exit 1
fi

# Tạo git worktree tạm từ HEAD
TMP_WORKTREE="$(mktemp -d -t fine-publish-wt-XXXXXX)"
cleanup() {
  log "Dọn dẹp git worktree tạm..."
  git worktree remove --force "$TMP_WORKTREE" >/dev/null 2>&1 || true
  rm -rf "$TMP_WORKTREE"
}
trap cleanup EXIT INT TERM

log "Tạo git worktree tạm từ commit HEAD tại $TMP_WORKTREE..."
git worktree add --detach "$TMP_WORKTREE" HEAD >/dev/null

log "Phát hành version $VERSION ($PLATFORM) lên $REGISTRY..."

for target in server web ai-router; do
  image_name="fine-designer-$target"
  log "Build và push image $target ($image_name)..."
  if ! docker buildx build --platform "$PLATFORM" \
    -f "$TMP_WORKTREE/deploy/site/Dockerfile" \
    --target "$target" \
    --label "org.opencontainers.image.version=$VERSION" \
    -t "$REGISTRY/$image_name:$VERSION" \
    -t "$REGISTRY/$image_name:latest" \
    --push "$TMP_WORKTREE"; then
    warn "Build hoặc push image $target thất bại."
    print_login_guide
    die "Phát hành $target thất bại."
  fi
done

log "========================================================================"
log "Đã phát hành thành công phiên bản $VERSION lên $REGISTRY:"
log "  - $REGISTRY/fine-designer-server:$VERSION"
log "  - $REGISTRY/fine-designer-server:latest"
log "  - $REGISTRY/fine-designer-web:$VERSION"
log "  - $REGISTRY/fine-designer-web:latest"
log "  - $REGISTRY/fine-designer-ai-router:$VERSION (+ latest)"
log "========================================================================"
