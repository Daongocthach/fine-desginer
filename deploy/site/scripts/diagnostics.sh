#!/usr/bin/env bash
# Thu thập thông tin chẩn đoán thành một file .tar.gz để mang về văn phòng phân tích
# (site không có remote). Secrets trong .env được che trước khi đưa vào gói.
#
#   sudo /opt/fine-design/scripts/diagnostics.sh [thư-mục-đích]

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FINE_HOME="${FINE_HOME:-$(cd "$SCRIPT_DIR/.." && pwd)}"
# shellcheck source=common.sh
source "$SCRIPT_DIR/common.sh"
set +e  # thu thập được bao nhiêu thì lấy bấy nhiêu

OUT_ROOT="${1:-$FINE_HOME}"
SITE="$(env_get SITE_NAME)"
NAME="fine-diagnostics-${SITE:-site}-$(date +%Y%m%d-%H%M%S)"
WORK="$(mktemp -d)"
DIR="$WORK/$NAME"
mkdir -p "$DIR/logs"

run() { local file="$1"; shift; { echo "\$ $*"; "$@"; } >"$DIR/$file" 2>&1; }

log "Thu thập thông tin hệ thống..."
{
  echo "site:      ${SITE:-?}"
  echo "version:   $(env_get FINE_VERSION)"
  echo "fine_home: $FINE_HOME"
  echo "time:      $(date '+%F %T %Z') (UTC $(date -u '+%F %T'))"
  echo "uptime:    $(uptime)"
} >"$DIR/summary.txt"
run os.txt uname -a
[ -f /etc/os-release ] && cp /etc/os-release "$DIR/os-release.txt"
command -v timedatectl >/dev/null && run time.txt timedatectl
run disk.txt df -h
run memory.txt free -m
command -v ip >/dev/null && run network.txt ip -br addr
command -v ip >/dev/null && run routes.txt ip route

log "Thông tin Docker..."
run docker-version.txt docker version
run docker-images.txt docker images --filter "reference=fine-design/*"
run compose-ps.txt dc ps -a
run docker-df.txt docker system df
for service in server web postgres; do
  dc logs --no-color --timestamps --tail 3000 "$service" >"$DIR/logs/$service.log" 2>&1
done

log "Health check..."
{
  for path in /api/health /api/health/ready; do
    echo "== $path"
    dc exec -T server curl -sS -m 5 "http://127.0.0.1:3000$path"
    echo
  done
  if tls_enabled; then
    echo "== HTTPS qua nginx"
    curl -sk -m 5 -o /dev/null -w '%{http_code}\n' "https://127.0.0.1:$(env_get HTTPS_PORT)/"
  else
    echo "== HTTP qua nginx (FINE_TLS=off)"
    curl -s -m 5 -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:$(env_get HTTP_PORT)/"
  fi
  echo "== Database"
  dc exec -T postgres psql -U fine -d fine_design -At -c \
    "select 'migrations', count(*) from _prisma_migrations where finished_at is not null union all select 'users', count(*) from users union all select 'projects', count(*) from projects;"
} >"$DIR/health.txt" 2>&1

log "Cấu hình (đã che secret)..."
sed -E 's/^((POSTGRES_PASSWORD|JWT_SECRET|DATABASE_CONNECTIONS_ENCRYPTION_KEY|AI_API_KEY)=).*/\1"***"/' \
  "$FINE_HOME/.env" >"$DIR/env.redacted" 2>/dev/null
cp "$FINE_HOME/docker-compose.yml" "$DIR/" 2>/dev/null
[ -f "$FINE_HOME/certs/server.crt" ] && \
  docker run --rm --network none --entrypoint "" -v "$FINE_HOME/certs/server.crt:/c.crt:ro" "$(server_image)" \
    openssl x509 -in /c.crt -noout -subject -dates -ext subjectAltName >"$DIR/certificate.txt" 2>&1
find "$FINE_HOME/backups" -mindepth 1 -maxdepth 1 -type d -printf '%TF %TT  %f\n' 2>/dev/null | sort -r | head -20 >"$DIR/backups.txt"

mkdir -p "$OUT_ROOT"
tar -czf "$OUT_ROOT/$NAME.tar.gz" -C "$WORK" "$NAME"
rm -rf "$WORK"
log "Đã tạo: $OUT_ROOT/$NAME.tar.gz — chép ra USB và gửi cho đội hỗ trợ."
