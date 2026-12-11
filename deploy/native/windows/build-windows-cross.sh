#!/usr/bin/env bash
# Cross-builds the Windows 1-click installer on macOS/Linux (no Windows needed):
#   deploy/native/out/FineDesign-v<Version>-win-x64.exe
# Same stage layout as build-windows.ps1, but:
#   - win32 node_modules come from pnpm/npm --os=win32 --cpu=x64 (hoisted, no symlinks)
#   - Python packages come from win_amd64 wheels (pip --platform)
#   - Inno Setup runs in Docker (amake/innosetup, wine)
# Requires: node, pnpm, npm, python3 (+pip), curl, unzip, docker.
#
# Usage: ./deploy/native/windows/build-windows-cross.sh 1.0.0
set -euo pipefail

VERSION="${1:?Usage: $0 <version>}"
NODE_VERSION="${NODE_VERSION:-22.14.0}"
PG_VERSION="${PG_VERSION:-17.4-1}"
NGINX_VERSION="${NGINX_VERSION:-1.27.4}"
PYTHON_VERSION="${PYTHON_VERSION:-3.12.9}"
WINSW_VERSION="${WINSW_VERSION:-2.12.0}"
NINEROUTER_VERSION="${NINEROUTER_VERSION:-0.5.123}"
ISCC_IMAGE="${ISCC_IMAGE:-amake/innosetup:latest}"

REPO_ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
NATIVE_ROOT="$REPO_ROOT/deploy/native"
CACHE_DIR="$NATIVE_ROOT/cache/win-x64"
OUT_DIR="$NATIVE_ROOT/out"
STAGE="$OUT_DIR/stage-win-x64"
WORK="$OUT_DIR/work-win-x64"

log() { printf '\n==> %s\n' "$*"; }

fetch() { # url filename -> prints cached path
  local dest="$CACHE_DIR/$2"
  if [ ! -s "$dest" ]; then
    echo "Downloading $1 ..." >&2
    curl -fL --retry 3 -o "$dest.part" "$1"
    mv "$dest.part" "$dest"
  fi
  echo "$dest"
}

mkdir -p "$CACHE_DIR" "$OUT_DIR"
rm -rf "$STAGE" "$WORK"
mkdir -p "$STAGE"/{runtime,server,web,scripts,tools} "$WORK"

log "1. Node.js $NODE_VERSION (win-x64)"
zip="$(fetch "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-win-x64.zip" "node-v$NODE_VERSION-win-x64.zip")"
unzip -q "$zip" -d "$WORK/node"
mv "$WORK/node/node-v$NODE_VERSION-win-x64" "$STAGE/runtime/node"

log "2. PostgreSQL $PG_VERSION (win-x64, trimmed)"
zip="$(fetch "https://get.enterprisedb.com/postgresql/postgresql-$PG_VERSION-windows-x64-binaries.zip" "pg-$PG_VERSION-win-x64.zip")"
unzip -q "$zip" -d "$WORK/pg"
mv "$WORK/pg/pgsql" "$STAGE/runtime/postgres"
for trim in "pgAdmin 4" doc include StackBuilder symbols; do rm -rf "$STAGE/runtime/postgres/$trim"; done

log "3. Nginx $NGINX_VERSION"
zip="$(fetch "https://nginx.org/download/nginx-$NGINX_VERSION.zip" "nginx-$NGINX_VERSION.zip")"
unzip -q "$zip" -d "$WORK/nginx"
mv "$WORK/nginx/nginx-$NGINX_VERSION" "$STAGE/runtime/nginx"

log "4. WinSW $WINSW_VERSION"
cp "$(fetch "https://github.com/winsw/winsw/releases/download/v$WINSW_VERSION/WinSW-x64.exe" "WinSW-$WINSW_VERSION-x64.exe")" "$STAGE/tools/winsw.exe"

log "5. Python $PYTHON_VERSION embeddable + cascadio (win_amd64 wheels)"
zip="$(fetch "https://www.python.org/ftp/python/$PYTHON_VERSION/python-$PYTHON_VERSION-embed-amd64.zip" "python-$PYTHON_VERSION-embed-amd64.zip")"
unzip -q "$zip" -d "$STAGE/runtime/python"
pth="$(ls "$STAGE"/runtime/python/python*._pth | head -1)"
sed -i.bak 's/^#import site/import site/' "$pth" && rm -f "$pth.bak"
grep -q '^Lib\\site-packages' "$pth" || printf 'Lib\\site-packages\r\n' >> "$pth"
py_short="$(echo "$PYTHON_VERSION" | cut -d. -f1,2)"
python3 -m pip install --quiet --no-cache-dir --disable-pip-version-check \
  --target "$STAGE/runtime/python/Lib/site-packages" \
  --platform win_amd64 --python-version "$py_short" --implementation cp --only-binary=:all: \
  -r "$REPO_ROOT/designer-server/scripts/cad-converter-requirements.txt"

log "6. 9Router $NINEROUTER_VERSION (win32 deps)"
mkdir -p "$STAGE/runtime/ai-router"
npm install --prefix "$STAGE/runtime/ai-router" "9router@$NINEROUTER_VERSION" \
  --os=win32 --cpu=x64 --no-audit --no-fund --ignore-scripts --loglevel=error

log "7. designer-web (SPA + runtime template)"
(
  cd "$REPO_ROOT/designer-web"
  [ -d node_modules ] || npm ci --no-audit --no-fund
  VITE_API_URL=/api npm run build   # also builds dist-runtime
)
cp -R "$REPO_ROOT/designer-web/dist" "$STAGE/web/dist"
cp -R "$REPO_ROOT/designer-web/dist-runtime" "$STAGE/web/dist-runtime"

log "8. designer-server (build here, win32 node_modules in a clean copy)"
(
  cd "$REPO_ROOT/designer-server"
  [ -d node_modules ] || pnpm install --frozen-lockfile
  pnpm build
)
SRV="$WORK/server"
mkdir -p "$SRV"
for f in package.json pnpm-lock.yaml pnpm-workspace.yaml prisma.config.ts; do
  [ -e "$REPO_ROOT/designer-server/$f" ] && cp "$REPO_ROOT/designer-server/$f" "$SRV/"
done
cp -R "$REPO_ROOT/designer-server/prisma" "$SRV/prisma"
(
  cd "$SRV"
  # Flat node_modules (no pnpm symlinks) + win32-x64 optional native packages.
  cat >> pnpm-workspace.yaml <<'EOF'

nodeLinker: hoisted
supportedArchitectures:
  os: [win32, current]
  cpu: [x64, current]
EOF
  # PRISMA_CLI_BINARY_TARGETS makes @prisma/engines fetch the Windows schema engine too,
  # so `prisma migrate deploy` works offline on the target machine.
  PRISMA_CLI_BINARY_TARGETS="windows" pnpm install --frozen-lockfile
  pnpm exec prisma generate
)
cp -R "$REPO_ROOT/designer-server/dist" "$STAGE/server/dist"
cp -R "$SRV/prisma" "$STAGE/server/prisma"
cp -R "$SRV/node_modules" "$STAGE/server/node_modules"
cp "$SRV/package.json" "$STAGE/server/package.json"
mkdir -p "$STAGE/server/scripts"
cp "$REPO_ROOT/designer-server/scripts/cad-to-glb.py" "$STAGE/server/scripts/cad-to-glb.py"
# Fingerprint of the server dependencies: build-update.sh packages refuse a mismatching install.
tr -d '\r' < "$REPO_ROOT/designer-server/pnpm-lock.yaml" | shasum -a 256 | cut -c1-64 > "$STAGE/server/.deps-hash"

log "8b. Sanity-check Windows native binaries"
need=(
  "server/node_modules/.prisma/client/query_engine-windows.dll.node"
  "server/node_modules/@img/sharp-win32-x64"
  "runtime/python/Lib/site-packages/cascadio"
  "runtime/ai-router/node_modules/9router/cli.js"
)
for p in "${need[@]}"; do
  [ -e "$STAGE/$p" ] || { echo "MISSING in stage: $p" >&2; exit 1; }
done
ls "$STAGE/server/node_modules/@prisma/engines/" | grep -i -q 'schema-engine-windows' \
  || echo "WARN: Windows schema-engine not pre-fetched; migrate deploy will need internet." >&2

log "9. Native setup scripts"
cp "$NATIVE_ROOT/windows/setup-native.ps1" "$NATIVE_ROOT/windows/uninstall-native.ps1" "$NATIVE_ROOT/windows/pre-upgrade.ps1" "$STAGE/scripts/"
cp "$NATIVE_ROOT/common/render-nginx-conf.mjs" "$STAGE/scripts/"
cp "$REPO_ROOT/deploy/site/server/bootstrap-admin.cjs" "$STAGE/scripts/"
# Drop macOS/symlink leftovers that Inno Setup cannot pack.
find "$STAGE" -name .DS_Store -delete
find "$STAGE" -type l -delete

log "10. Inno Setup (Docker: $ISCC_IMAGE)"
docker run --rm --platform linux/amd64 \
  -v "$REPO_ROOT/deploy/native:/work" -w /work/windows \
  "$ISCC_IMAGE" \
  "/DAppVersion=$VERSION" "/DStageDir=Z:\\work\\out\\stage-win-x64" "/DOutputDir=Z:\\work\\out" installer.iss

rm -rf "$WORK"
EXE="$OUT_DIR/FineDesign-v$VERSION-win-x64.exe"
(cd "$OUT_DIR" && shasum -a 256 "$(basename "$EXE")" > "$(basename "$EXE").sha256")
log "Built: $EXE ($(du -h "$EXE" | cut -f1))"
