#!/bin/bash
# Bam dup tren Mac: build goi cap nhat code (~1 phut) cho may Windows da cai FineDesign.
# Chep ZIP sang Windows, giai nen, bam dup CAP-NHAT.bat. Du lieu tren Windows giu nguyen.
set -Eeuo pipefail

REPO_ROOT="$(cd "$(dirname "$0")" && pwd)"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
cd "$REPO_ROOT"

finish() {
  result=$?
  if [ "$result" -ne 0 ]; then
    printf '\nDong goi THAT BAI. Xem loi o tren.\n'
  fi
  printf '\nNhan Enter de dong cua so...'
  read -r _ || true
  exit "$result"
}
trap finish EXIT

"$REPO_ROOT/deploy/native/windows/build-update.sh"
ZIP_PATH="$(ls -t "$REPO_ROOT"/deploy/native/out/FineDesign-CapNhat-*.zip | head -1)"
printf '\nXONG: %s\n' "$ZIP_PATH"
printf 'Chep ZIP sang Windows, giai nen, bam dup CAP-NHAT.bat.\n'
open -R "$ZIP_PATH"
