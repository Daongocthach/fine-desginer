#!/bin/sh
# FineDesign — sinh /etc/nginx/conf.d/fine-design.conf lúc container web khởi động.
#
# FINE_TLS=off (mặc định): chỉ HTTP trên cổng 80 (máy chủ map ra HTTP_PORT, mặc định 18080).
#   Dùng cho mạng xưởng/OT không có chứng chỉ: trình duyệt, MCP client kết nối thẳng http://.
# FINE_TLS=on: HTTPS trên 443 bằng certs/server.crt (CA nội bộ do install tạo);
#   cổng 80 chỉ chuyển hướng sang https://$host:FINE_PUBLIC_HTTPS_PORT.
# Server dùng COOKIE_SECURE=auto nên cookie đăng nhập đúng theo giao thức thực tế.
set -e

CONF_FILE="/etc/nginx/conf.d/fine-design.conf"
TLS="$(printf '%s' "${FINE_TLS:-off}" | tr 'A-Z' 'a-z')"
HTTPS_PORT="${FINE_PUBLIC_HTTPS_PORT:-18443}"

case "$TLS" in
  on|true|1|yes) TLS=on ;;
  *) TLS=off ;;
esac

if [ "$TLS" = on ] && { [ ! -f /etc/nginx/certs/server.crt ] || [ ! -f /etc/nginx/certs/server.key ]; }; then
  echo "25-fine-design.sh: FINE_TLS=on nhưng thiếu certs/server.crt hoặc server.key → chạy HTTP" >&2
  TLS=off
fi

cat > "$CONF_FILE" << 'EOF'
upstream fine_server {
    server server:3000;
    keepalive 16;
}

map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      '';
}

EOF

if [ "$TLS" = off ]; then
  cat >> "$CONF_FILE" << 'EOF'
server {
    listen 80 default_server;
    server_name _;

    location = /nginx-health {
        access_log off;
        return 200 "ok\n";
    }

    include /etc/nginx/fine-app.conf;
}
EOF
  echo "25-fine-design.sh: chế độ HTTP (FINE_TLS=off)"
  exit 0
fi

cat >> "$CONF_FILE" << EOF
# HTTP: chỉ chuyển sang HTTPS (và health check nội bộ của container).
server {
    listen 80 default_server;
    server_name _;

    location = /nginx-health {
        access_log off;
        return 200 "ok\n";
    }

    location / {
        return 301 https://\$host:${HTTPS_PORT}\$request_uri;
    }
}

server {
    listen 443 ssl default_server;
    http2 on;
    server_name _;

    ssl_certificate     /etc/nginx/certs/server.crt;
    ssl_certificate_key /etc/nginx/certs/server.key;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_session_cache   shared:SSL:10m;
    ssl_session_timeout 1d;

    include /etc/nginx/fine-app.conf;
}
EOF
echo "25-fine-design.sh: chế độ HTTPS (FINE_TLS=on), chuyển hướng tới cổng ${HTTPS_PORT}"
