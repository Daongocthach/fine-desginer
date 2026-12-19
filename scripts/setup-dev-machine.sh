#!/usr/bin/env bash
# Dung moi truong code FineDesign tren may Mac moi, sau khi da git clone repo.
#
#   scripts/setup-dev-machine.sh [thu-muc-du-lieu]
#
# thu-muc-du-lieu: thu muc tao bang scripts/export-for-new-machine.sh o may cu
# (mac dinh ~/Desktop/fd-transfer neu co). Khong co thi dung DB trong + .env moi.
# Chay lai nhieu lan duoc; nap du lieu se GHI DE DB/uploads/storage local.
set -Eeuo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SERVER_DIR="$REPO_ROOT/designer-server"
WEB_DIR="$REPO_ROOT/designer-web"
DATA="${1:-$HOME/Desktop/fd-transfer}"
[ -d "$DATA" ] || DATA=""

log()  { printf '\n\033[1;34m[setup]\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[canh bao]\033[0m %s\n' "$*" >&2; }
die()  { printf '\033[1;31m[loi]\033[0m %s\n' "$*" >&2; exit 1; }

[ "$(uname)" = "Darwin" ] || die "Script nay danh cho macOS."

# ---------- 1. Cong cu ----------
if ! command -v brew >/dev/null 2>&1; then
  [ -x /opt/homebrew/bin/brew ] || die 'Chua co Homebrew. Cai truoc: /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"'
fi
[ -x /opt/homebrew/bin/brew ] && eval "$(/opt/homebrew/bin/brew shellenv)"

need_formula() { brew list --formula "$1" >/dev/null 2>&1 || { log "brew install $1"; brew install "$1"; }; }

node_major() { node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0; }
if [ "$(node_major)" -lt 22 ]; then
  need_formula node@22
  export PATH="$(brew --prefix node@22)/bin:$PATH"
  grep -q 'node@22' "$HOME/.zshrc" 2>/dev/null \
    || echo 'export PATH="$(brew --prefix node@22)/bin:$PATH"' >> "$HOME/.zshrc"
fi
command -v pnpm >/dev/null 2>&1 || { log "npm i -g pnpm"; npm install -g pnpm; }
# Giong may dev goc: PostgreSQL 18 cua Homebrew chay nen (brew services), user = user macOS.
need_formula postgresql@18
PG_BIN="$(brew --prefix postgresql@18)/bin"
need_formula python@3.12

# ---------- 2. Cau hinh .env / .local ----------
ENV_FILE="$SERVER_DIR/.env"
untar_to() { # untar_to <file> <thu-muc>
  [ -f "$1" ] || return 0
  mkdir -p "$2" && tar -xzf "$1" -C "$2"
}
if [ -n "$DATA" ]; then
  log "Dung du lieu tu: $DATA"
  [ -f "$DATA/server.env" ] && cp "$DATA/server.env" "$ENV_FILE"
  untar_to "$DATA/root-local.tar.gz" "$REPO_ROOT/.local"
  untar_to "$DATA/server-local.tar.gz" "$SERVER_DIR/.local"
fi
if [ ! -f "$ENV_FILE" ]; then
  log "Tao .env moi tu .env.example (secret ngau nhien)"
  cp "$SERVER_DIR/.env.example" "$ENV_FILE"
  set_env() { # set_env KEY VALUE (thay dong KEY= hoac them moi)
    if grep -qE "^$1=" "$ENV_FILE"; then
      sed -i '' "s|^$1=.*|$1=\"$2\"|" "$ENV_FILE"
    else
      printf '%s="%s"\n' "$1" "$2" >> "$ENV_FILE"
    fi
  }
  set_env JWT_SECRET "$(openssl rand -hex 32)"
  set_env DATABASE_CONNECTIONS_ENCRYPTION_KEY "$(openssl rand -base64 32)"
fi
# Duong dan tuyet doi cua may cu -> may nay
CAD_PY="$SERVER_DIR/.cad-venv/bin/python"
if grep -qE '^CAD_CONVERTER_PYTHON=' "$ENV_FILE"; then
  sed -i '' "s|^CAD_CONVERTER_PYTHON=.*|CAD_CONVERTER_PYTHON=\"$CAD_PY\"|" "$ENV_FILE"
fi

# DB local cua may nay: user macOS hien tai, khong mat khau (trust cua Homebrew)
DB_NAME="fine_design"
DB_URL="postgresql://$(whoami)@localhost:5432/$DB_NAME"
if grep -qE '^DATABASE_URL=' "$ENV_FILE"; then
  sed -i '' "s|^DATABASE_URL=.*|DATABASE_URL=\"$DB_URL\"|" "$ENV_FILE"
else
  printf 'DATABASE_URL="%s"\n' "$DB_URL" >> "$ENV_FILE"
fi

# ---------- 3. Postgres ----------
log "Khoi dong PostgreSQL 18 (brew services)"
brew services start postgresql@18 >/dev/null || true
for _ in $(seq 1 30); do "$PG_BIN/pg_isready" -h localhost >/dev/null 2>&1 && break; sleep 1; done
"$PG_BIN/pg_isready" -h localhost >/dev/null 2>&1 \
  || die "PostgreSQL khong chay. Neu cong 5432 dang bi Postgres/Docker khac chiem, tat no roi chay lai."
"$PG_BIN/psql" -h localhost -d postgres -tAc "select 1 from pg_database where datname='$DB_NAME'" | grep -q 1 \
  || { log "Tao database $DB_NAME"; "$PG_BIN/createdb" -h localhost "$DB_NAME"; }

log "Cai package backend"
(cd "$SERVER_DIR" && pnpm install)

if [ -n "$DATA" ] && [ -f "$DATA/database.dump" ]; then
  log "Nap database.dump (ghi de DB local)"
  # pg_restore tra ve 1 khi chi co canh bao (vd 'does not exist' luc --clean): khong dung lai.
  "$PG_BIN/pg_restore" --clean --if-exists --no-owner --no-acl -d "$DB_URL" "$DATA/database.dump" \
    || warn "pg_restore bao loi/canh bao o tren; thuong la vo hai neu DB moi tao."
  log "Giai nen uploads / storage"
  untar_to "$DATA/uploads.tar.gz" "$SERVER_DIR/uploads"
  untar_to "$DATA/storage.tar.gz" "$SERVER_DIR/storage"
  if [ -f "$DATA/9router.tar.gz" ]; then
    log "Khoi phuc ~/.9router"
    untar_to "$DATA/9router.tar.gz" "$HOME/.9router"
  fi
  if [ -f "$DATA/claude-memory.tar.gz" ]; then
    MEM_DIR="$HOME/.claude/projects/$(printf '%s' "$REPO_ROOT" | tr '/' '-')/memory"
    log "Khoi phuc memory Claude -> $MEM_DIR"
    untar_to "$DATA/claude-memory.tar.gz" "$MEM_DIR"
  fi
fi
mkdir -p "$SERVER_DIR/uploads" "$SERVER_DIR/storage/releases" "$SERVER_DIR/storage/runtime" "$SERVER_DIR/storage/work"

log "Prisma generate + migrate deploy"
(cd "$SERVER_DIR" && pnpm prisma:generate && pnpm prisma:deploy)

log "CAD converter (.cad-venv)"
(cd "$SERVER_DIR" && PATH="$(brew --prefix python@3.12)/libexec/bin:$PATH" pnpm cad:setup) \
  || warn "cad:setup loi - chi anh huong chuyen doi STEP/IGES lon; chay lai 'pnpm cad:setup' sau."

command -v 9router >/dev/null 2>&1 || { log "npm i -g 9router"; npm install -g 9router || warn "Khong cai duoc 9router (AI designer)."; }

# ---------- 4. Frontend ----------
log "Cai package frontend + build runtime"
(cd "$WEB_DIR" && npm install && npm run build:runtime)

cat <<EOF

$(printf '\033[1;32m')XONG.$(printf '\033[0m') Chay 2 terminal:
  cd "$SERVER_DIR" && pnpm start:dev
  cd "$WEB_DIR" && npm run dev
Roi mo http://localhost:5173
EOF
[ -n "$DATA" ] && printf '\nNho xoa "%s" (chua secret) khi da chay on.\n' "$DATA"
exit 0
