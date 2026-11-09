#!/bin/bash
# Bam dup tren Mac de tao goi Windows kem toan bo du lieu hien tai.
set -Eeuo pipefail

REPO_ROOT="$(cd "$(dirname "$0")" && pwd)"
export PATH="/opt/homebrew/bin:/usr/local/bin:/Applications/Docker.app/Contents/Resources/bin:$PATH"
cd "$REPO_ROOT"

finish() {
  result=$?
  if [ "$result" -ne 0 ]; then
    printf '\nDong goi THAT BAI. Xem loi o tren; khong dung goi dang tao do.\n'
  fi
  printf '\nNhan Enter de dong cua so...'
  read -r _ || true
  exit "$result"
}
trap finish EXIT

if ! docker info >/dev/null 2>&1; then
  printf 'Hay mo Docker Desktop, cho Engine running roi bam lai file nay.\n'
  exit 1
fi

STAMP="$(date +%Y%m%d-%H%M%S)"
VERSION="$(node -p "require('./designer-web/package.json').version")-${STAMP}-replace-data"
DATA_DIR="$REPO_ROOT/deploy/site/out/dev-data-${STAMP}"

printf '\nXuat du lieu va dong goi code hien tai cho Windows...\n'
"$REPO_ROOT/deploy/site/scripts/export-dev-data.sh" "$DATA_DIR"
"$REPO_ROOT/deploy/site/scripts/package.sh" \
  --version "$VERSION" --platform linux/amd64 --zip --with-dev-data "$DATA_DIR"

ZIP_PATH="$REPO_ROOT/deploy/site/out/fine-designer-site-${VERSION}-amd64.zip"
printf '\nXONG: %s\n' "$ZIP_PATH"
printf 'Chep ZIP sang Windows, giai nen, chay NANG-CAP-VA-GHI-DE-DU-LIEU.bat va go REPLACE.\n'
open -R "$ZIP_PATH"
