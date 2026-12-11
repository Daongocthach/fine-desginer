#!/usr/bin/env bash
# Builds a single self-extracting 1-click Linux installer:
#   deploy/native/out/fine-design-v<VERSION>-linux-x64.run
# Works directly on macOS or Linux (requires Docker).
set -euo pipefail

VERSION="${1:-}"
PLATFORM="${2:-linux/amd64}"

if [ -z "$VERSION" ]; then
  echo "Usage: $0 <version> [linux/amd64|linux/arm64]" >&2
  exit 1
fi

ARCH_LABEL="x64"
[ "$PLATFORM" = "linux/arm64" ] && ARCH_LABEL="arm64"

REPO_ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
OUT_DIR="$REPO_ROOT/deploy/native/out"
mkdir -p "$OUT_DIR"

IMAGE_TAG="fine-design-native-builder:${VERSION}-${ARCH_LABEL}"
PAYLOAD_TAR="$OUT_DIR/payload-${VERSION}-${ARCH_LABEL}.tar.gz"
RUN_FILE="$OUT_DIR/fine-design-v${VERSION}-linux-${ARCH_LABEL}.run"

echo "Building Linux native payload (${PLATFORM}) for v${VERSION}..."
docker buildx build \
  --platform "$PLATFORM" \
  --load \
  -f "$REPO_ROOT/deploy/native/linux/Dockerfile.builder" \
  --build-arg "APP_VERSION=${VERSION}" \
  -t "$IMAGE_TAG" \
  "$REPO_ROOT"

CONTAINER_ID="$(docker create "$IMAGE_TAG")"
trap 'docker rm -f "$CONTAINER_ID" >/dev/null 2>&1 || true' EXIT
docker cp "${CONTAINER_ID}:/payload.tar.gz" "$PAYLOAD_TAR"

cat > "$RUN_FILE" <<'HEADER'
#!/usr/bin/env bash
set -euo pipefail
TMPDIR_EXTRACT="$(mktemp -d /tmp/fine-design-install.XXXXXX)"
trap 'rm -rf "$TMPDIR_EXTRACT"' EXIT
ARCHIVE_LINE="$(awk '/^__ARCHIVE_BELOW__$/ {print NR + 1; exit 0;}' "$0")"
echo "Đang giải nén bộ cài FineDesign..."
tail -n +"$ARCHIVE_LINE" "$0" | tar -xzf - -C "$TMPDIR_EXTRACT"
exec bash "$TMPDIR_EXTRACT/scripts/install-native.sh" "$@"
__ARCHIVE_BELOW__
HEADER

cat "$PAYLOAD_TAR" >> "$RUN_FILE"
chmod +x "$RUN_FILE"
rm -f "$PAYLOAD_TAR"

echo "Built: $RUN_FILE"
