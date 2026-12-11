#!/usr/bin/env bash
# Builds a small code-only update for an existing native Windows install (no Inno Setup,
# no runtimes): deploy/native/out/FineDesign-CapNhat-<time>.zip
#   app\            files copied over C:\Program Files\FineDesign (server, web, scripts)
#   scripts\apply-update.ps1, CAP-NHAT.bat
# Needs a full .exe install with the same server dependencies (pnpm-lock.yaml); when they
# differ, apply-update.ps1 refuses and asks for a new .exe build.
#
# Usage: ./deploy/native/windows/build-update.sh
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
NATIVE_ROOT="$REPO_ROOT/deploy/native"
OUT_DIR="$NATIVE_ROOT/out"
STAMP="$(date +%Y%m%d-%H%M%S)"
NAME="FineDesign-CapNhat-$STAMP"
PKG="$OUT_DIR/$NAME"
APP="$PKG/app"

log() { printf '\n==> %s\n' "$*"; }

mkdir -p "$APP"/{server/scripts,server/node_modules/.prisma,web,scripts} "$PKG/scripts"

log "1. designer-web (SPA + runtime template)"
(
  cd "$REPO_ROOT/designer-web"
  [ -d node_modules ] || npm ci --no-audit --no-fund
  VITE_API_URL=/api npm run build   # also builds dist-runtime
)
cp -R "$REPO_ROOT/designer-web/dist" "$APP/web/dist"
cp -R "$REPO_ROOT/designer-web/dist-runtime" "$APP/web/dist-runtime"

log "2. designer-server (dist + Prisma client with the Windows engine)"
SRV_SRC="$REPO_ROOT/designer-server"
(
  cd "$SRV_SRC"
  [ -d node_modules ] || pnpm install --frozen-lockfile
  pnpm build
)
# Generate the client in the same hoisted win32 layout as the full build (its paths are
# baked into the generated files). The work copy is cached and reinstalled only when
# pnpm-lock.yaml changes.
GEN="$OUT_DIR/update-prisma-work"
deps_hash="$(tr -d '\r' < "$SRV_SRC/pnpm-lock.yaml" | shasum -a 256 | cut -c1-64)"
if [ "$(cat "$GEN/.deps-hash" 2>/dev/null)" != "$deps_hash" ]; then
  rm -rf "$GEN" && mkdir -p "$GEN"
  for f in package.json pnpm-lock.yaml pnpm-workspace.yaml prisma.config.ts; do
    [ -e "$SRV_SRC/$f" ] && cp "$SRV_SRC/$f" "$GEN/"
  done
  cat >> "$GEN/pnpm-workspace.yaml" <<'YAML'

nodeLinker: hoisted
supportedArchitectures:
  os: [win32, current]
  cpu: [x64, current]
YAML
  (cd "$GEN" && pnpm install --frozen-lockfile)
  echo "$deps_hash" > "$GEN/.deps-hash"
fi
rm -rf "$GEN/prisma" && cp -R "$SRV_SRC/prisma" "$GEN/prisma"
(cd "$GEN" && pnpm exec prisma generate)
client="$GEN/node_modules/.prisma/client"
[ -f "$client/query_engine-windows.dll.node" ] || { echo "MISSING Windows Prisma engine in $client" >&2; exit 1; }
# Copy without the macOS/Linux engines (the Windows one is all the target needs).
rsync -a --exclude '*darwin*' --exclude '*debian*' "$client/" "$APP/server/node_modules/.prisma/client/"
cp -R "$SRV_SRC/dist" "$APP/server/dist"
cp -R "$SRV_SRC/prisma" "$APP/server/prisma"
cp "$SRV_SRC/package.json" "$APP/server/package.json"
cp "$SRV_SRC/scripts/cad-to-glb.py" "$APP/server/scripts/cad-to-glb.py"
# Same fingerprint the full build writes, so the target can tell its node_modules still fit.
echo "$deps_hash" > "$APP/server/.deps-hash"
echo "$STAMP" > "$APP/BUILD.txt"

log "3. Native scripts"
cp "$NATIVE_ROOT/windows/setup-native.ps1" "$NATIVE_ROOT/windows/uninstall-native.ps1" \
   "$NATIVE_ROOT/windows/pre-upgrade.ps1" "$NATIVE_ROOT/common/render-nginx-conf.mjs" \
   "$REPO_ROOT/deploy/site/server/bootstrap-admin.cjs" "$APP/scripts/"
cp "$NATIVE_ROOT/windows/apply-update.ps1" "$PKG/scripts/"
cp "$NATIVE_ROOT/windows/CAP-NHAT.bat" "$PKG/"
find "$PKG" -name .DS_Store -delete

log "4. Zip"
rm -f "$OUT_DIR"/FineDesign-CapNhat-*.zip   # keep only the newest update
(cd "$OUT_DIR" && zip -q -r -X "$NAME.zip" "$NAME")
rm -rf "$PKG"
log "Built: $OUT_DIR/$NAME.zip ($(du -h "$OUT_DIR/$NAME.zip" | cut -f1))"
