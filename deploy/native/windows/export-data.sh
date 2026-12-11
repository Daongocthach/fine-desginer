#!/usr/bin/env bash
# Exports this Mac's FineDesign data (database, uploads, storage, 9Router, secrets) into a
# package that a native Windows install imports with one double-click (NHAP-DU-LIEU.bat).
#
# Usage: ./deploy/native/windows/export-data.sh
# Output: deploy/native/out/FineDesign-DuLieu-<time>.zip  (contains secrets: never commit/share publicly)
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
WIN_DIR="$REPO_ROOT/deploy/native/windows"
OUT_DIR="$REPO_ROOT/deploy/native/out"
NAME="FineDesign-DuLieu-$(date +%Y%m%d-%H%M%S)"
PKG="$OUT_DIR/$NAME"

mkdir -p "$PKG/scripts"

# Leave out files the database no longer points to: uploads of deleted projects and
# release folders without a project_publications row (deleted projects/releases).
SERVER_DIR="$REPO_ROOT/designer-server"
DB_URL="$(grep -E '^DATABASE_URL=' "$SERVER_DIR/.env" | tail -n1 | cut -d= -f2- | tr -d "\"'")"
DB_URL="${DB_URL%%\?*}"
EXCLUDE_FILE="$OUT_DIR/.export-exclude-$$"
trap 'rm -f "$EXCLUDE_FILE"' EXIT
projects="$(psql "$DB_URL" -tAc "select id from projects")"
releases="$(psql "$DB_URL" -tAc "select project_id || '/' || id from project_publications")"
: > "$EXCLUDE_FILE"
for d in "$SERVER_DIR"/uploads/projects/*/; do
  [ -d "$d" ] || continue
  id="$(basename "$d")"
  grep -qx "$id" <<<"$projects" || echo "./projects/$id" >> "$EXCLUDE_FILE"
done
for d in "$SERVER_DIR"/storage/releases/*/*/; do
  [ -d "$d" ] || continue
  rel="$(basename "$(dirname "$d")")/$(basename "$d")"
  grep -qx "$rel" <<<"$releases" || echo "./releases/$rel" >> "$EXCLUDE_FILE"
done
echo "Bo qua $(wc -l < "$EXCLUDE_FILE" | tr -d ' ') thu muc khong con duoc database tham chieu."

FINE_EXPORT_EXCLUDE_FILE="$EXCLUDE_FILE" "$REPO_ROOT/deploy/site/scripts/export-dev-data.sh" "$PKG/data"
cp "$WIN_DIR/import-data.ps1" "$WIN_DIR/setup-native.ps1" "$PKG/scripts/"
cp "$WIN_DIR/NHAP-DU-LIEU.bat" "$PKG/"

# Archives inside are already gzip'd: store them (-0) so zipping is fast.
(cd "$OUT_DIR" && rm -f "$NAME.zip" && zip -0 -r -q -X "$NAME.zip" "$NAME")
rm -rf "$PKG"
echo "Built: $OUT_DIR/$NAME.zip ($(du -h "$OUT_DIR/$NAME.zip" | cut -f1))"
