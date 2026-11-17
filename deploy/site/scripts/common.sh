#!/usr/bin/env bash
# Hàm dùng chung cho các script cài đặt/vận hành tại site. Được `source`, không chạy trực tiếp.
# shellcheck disable=SC2034

set -Eeuo pipefail

# Thư mục cài đặt tại site (chứa docker-compose.yml, .env, certs/, backups/).
FINE_HOME="${FINE_HOME:-/opt/fine-design}"
COMPOSE_PROJECT="fine-design"

log()  { printf '\033[1;34m[fine]\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[cảnh báo]\033[0m %s\n' "$*" >&2; }
die()  { printf '\033[1;31m[lỗi]\033[0m %s\n' "$*" >&2; exit 1; }

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || die "Thiếu lệnh '$1'. $2"
}

require_docker() {
  require_cmd docker "Cài Docker Engine (bộ cài offline) trước."
  docker info >/dev/null 2>&1 || die "Không gọi được Docker daemon (chạy bằng sudo hoặc thêm user vào nhóm docker)."
  docker compose version >/dev/null 2>&1 || die "Thiếu Docker Compose v2 (plugin 'docker compose')."
}

# docker compose trỏ vào bản cài tại FINE_HOME.
dc() {
  docker compose --project-name "$COMPOSE_PROJECT" \
    --project-directory "$FINE_HOME" \
    -f "$FINE_HOME/docker-compose.yml" \
    --env-file "$FINE_HOME/.env" "$@"
}

# Đọc một biến từ .env (giá trị có thể có hoặc không có dấu ngoặc kép).
env_get() {
  local key="$1" file="${2:-$FINE_HOME/.env}"
  [ -f "$file" ] || return 0
  sed -n "s/^${key}=//p" "$file" | tail -n 1 | sed -e 's/^"//' -e 's/"$//'
}

# Ghi/thay một biến trong .env.
env_set() {
  local key="$1" value="$2" file="${3:-$FINE_HOME/.env}"
  local tmp
  tmp="$(mktemp "${file}.XXXXXX")"
  if grep -q "^${key}=" "$file"; then
    awk -v k="$key" -v v="$value" 'BEGIN{FS=OFS="="} $1==k {print k "=\"" v "\""; next} {print}' "$file" >"$tmp"
  else
    cat "$file" >"$tmp"
    printf '%s="%s"\n' "$key" "$value" >>"$tmp"
  fi
  chmod 600 "$tmp"
  mv -f "$tmp" "$file"
}

volume_name() { printf '%s_%s' "$COMPOSE_PROJECT" "$1"; }

# Chạy lệnh trong image server (có openssl, tar, node) để không phụ thuộc công cụ của máy chủ.
in_server_image() {
  local version
  version="$(env_get FINE_VERSION)"
  [ -n "$version" ] || die "Chưa có FINE_VERSION trong $FINE_HOME/.env"
  docker run --rm --network none --entrypoint "" "$@"
}

server_image() { printf 'fine-design/server:%s' "$(env_get FINE_VERSION)"; }

# Chờ một service đạt trạng thái healthy.
wait_healthy() {
  local service="$1" timeout="${2:-180}" waited=0 id status
  id="$(dc ps -q "$service")"
  [ -n "$id" ] || { warn "Service $service chưa chạy"; return 1; }
  while [ "$waited" -lt "$timeout" ]; do
    status="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$id" 2>/dev/null || echo unknown)"
    case "$status" in
      healthy) return 0 ;;
      unhealthy|exited|dead) warn "Service $service: $status"; return 1 ;;
    esac
    sleep 3
    waited=$((waited + 3))
  done
  warn "Hết thời gian chờ $service healthy (${timeout}s)"
  return 1
}

# Kiểm tra checksum của gói cài (SHA256SUMS trong thư mục gói).
verify_package() {
  local dir="$1"
  [ -f "$dir/SHA256SUMS" ] || die "Không thấy $dir/SHA256SUMS: gói không đầy đủ"
  log "Kiểm tra checksum gói cài..."
  (cd "$dir" && sha256sum --quiet -c SHA256SUMS) || die "Checksum không khớp: gói bị hỏng hoặc bị sửa. Chép lại gói."
}

load_images() {
  local dir="$1"
  log "Nạp Docker images (có thể mất vài phút)..."
  docker load -i "$dir/images/fine-design-images.tar"
}

# Sinh chứng chỉ HTTPS: CA nội bộ (giữ nguyên nếu đã có) + chứng chỉ server cho SITE_ADDRESSES.
# Cài certs/ca.crt vào các máy trạm để trình duyệt không cảnh báo.
generate_certs() {
  local certs="$FINE_HOME/certs" addresses san="" i=0 addr
  addresses="$(env_get SITE_ADDRESSES)"
  [ -n "$addresses" ] || die "SITE_ADDRESSES trống trong .env"
  mkdir -p "$certs"
  IFS=',' read -r -a list <<<"$addresses"
  for addr in "${list[@]}"; do
    addr="$(echo "$addr" | tr -d '[:space:]')"
    [ -n "$addr" ] || continue
    i=$((i + 1))
    if [[ "$addr" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
      san="${san:+$san,}IP:${addr}"
    else
      san="${san:+$san,}DNS:${addr}"
    fi
  done
  san="${san},DNS:localhost,IP:127.0.0.1"
  local site
  site="$(env_get SITE_NAME)"
  local image
  image="$(server_image)"
  log "Tạo chứng chỉ HTTPS cho: ${addresses}"
  in_server_image --user "$(id -u):$(id -g)" -v "$certs:/certs" -w /certs "$image" sh -eu -c '
    if [ ! -f ca.key ]; then
      openssl req -x509 -newkey rsa:3072 -nodes -days 3650 -sha256 \
        -keyout ca.key -out ca.crt -subj "/CN=FineDesign CA - '"$site"'" \
        -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign,cRLSign" 2>/dev/null
    fi
    openssl req -newkey rsa:2048 -nodes -keyout server.key -out server.csr \
      -subj "/CN=FineDesign '"$site"'" 2>/dev/null
    printf "subjectAltName=%s\nbasicConstraints=CA:FALSE\nkeyUsage=digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n" "'"$san"'" > server.ext
    openssl x509 -req -in server.csr -CA ca.crt -CAkey ca.key -CAcreateserial \
      -out server.crt -days 825 -sha256 -extfile server.ext 2>/dev/null
    rm -f server.csr server.ext
    chmod 600 ca.key server.key
    chmod 644 ca.crt server.crt
  '
}

# FINE_TLS=on → HTTPS; còn lại (mặc định off) → HTTP thuần.
tls_enabled() {
  case "$(env_get FINE_TLS | tr '[:upper:]' '[:lower:]')" in
    on|true|1|yes) return 0 ;;
    *) return 1 ;;
  esac
}

# Sinh CORS_ORIGINS (= địa chỉ truy cập) từ SITE_ADDRESSES + FINE_TLS + HTTP_PORT/HTTPS_PORT.
derive_cors_origins() {
  local addresses port scheme default_port origins="" addr
  addresses="$(env_get SITE_ADDRESSES)"
  if tls_enabled; then
    scheme=https; default_port=443; port="$(env_get HTTPS_PORT)"
  else
    scheme=http; default_port=80; port="$(env_get HTTP_PORT)"
  fi
  IFS=',' read -r -a list <<<"$addresses"
  for addr in "${list[@]}"; do
    addr="$(echo "$addr" | tr -d '[:space:]')"
    [ -n "$addr" ] || continue
    if [ -z "$port" ] || [ "$port" = "$default_port" ]; then
      origins="${origins:+$origins,}${scheme}://${addr}"
    else
      origins="${origins:+$origins,}${scheme}://${addr}:${port}"
    fi
  done
  printf '%s' "$origins"
}

check_time_sync() {
  if command -v timedatectl >/dev/null 2>&1; then
    if [ "$(timedatectl show -p NTPSynchronized --value 2>/dev/null || echo no)" != "yes" ]; then
      warn "Đồng hồ máy chủ chưa đồng bộ NTP. Giờ sai làm phiên đăng nhập hết hạn bất thường và lệch timestamp lịch sử."
      warn "Cấu hình NTP nội bộ (timedatectl / chrony) hoặc chỉnh giờ tay: $(date '+%F %T %Z')"
    fi
  fi
}

# Cảnh báo nếu dải cổng Runtime (RUNTIME_PORT_FIRST..LAST) đang bị tiến trình ngoài Docker chiếm:
# container web sẽ không khởi động được.
check_runtime_ports() {
  local first last busy p
  first="$(env_get RUNTIME_PORT_FIRST)"; first="${first:-9001}"
  last="$(env_get RUNTIME_PORT_LAST)"; last="${last:-9050}"
  command -v ss >/dev/null 2>&1 || return 0
  busy="$(ss -Hltnp 2>/dev/null | grep -v -E 'docker-proxy|dockerd' | awk '{n=split($4,a,":"); print a[n]}' || true)"
  # Cổng web (HTTP_PORT/HTTPS_PORT) cũng phải trống, nếu không container web không khởi động.
  local web_port
  for web_port in "$(env_get HTTP_PORT)" "$(env_get HTTPS_PORT)"; do
    [ -n "$web_port" ] || continue
    if printf '%s\n' $busy | grep -qx "$web_port"; then
      warn "Cổng web $web_port đang bị chương trình khác chiếm: container web sẽ không khởi động."
      warn "Đổi HTTP_PORT/HTTPS_PORT trong .env, chạy lại update-addresses.sh để cập nhật CORS_ORIGINS."
    fi
  done
  for p in $busy; do
    if [ "$p" -ge "$first" ] 2>/dev/null && [ "$p" -le "$last" ]; then
      warn "Cổng Runtime $p (dải $first-$last) đang bị chương trình khác chiếm: container web sẽ không khởi động."
      warn "Tắt chương trình đó hoặc đổi RUNTIME_PORT_FIRST/LAST trong .env."
      return 0
    fi
  done
}
