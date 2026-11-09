#!/bin/sh
set -e

CONF_FILE="/etc/nginx/conf.d/fine-runtime-ports.conf"

if [ -z "$RUNTIME_PORT_FIRST" ] || [ -z "$RUNTIME_PORT_LAST" ]; then
    rm -f "$CONF_FILE"
    exit 0
fi

if [ "$RUNTIME_PORT_FIRST" -gt "$RUNTIME_PORT_LAST" ] 2>/dev/null; then
    echo "30-fine-runtime-ports.sh: RUNTIME_PORT_FIRST ($RUNTIME_PORT_FIRST) > RUNTIME_PORT_LAST ($RUNTIME_PORT_LAST), skipping" >&2
    rm -f "$CONF_FILE"
    exit 0
fi

tmp_conf="${CONF_FILE}.tmp"
cat << 'EOF' > "$tmp_conf"
server {
EOF

p="$RUNTIME_PORT_FIRST"
while [ "$p" -le "$RUNTIME_PORT_LAST" ]; do
    echo "    listen $p;" >> "$tmp_conf"
    p=$((p + 1))
done

cat << 'EOF' >> "$tmp_conf"
    server_name _;
    client_max_body_size 0;

    location / {
        proxy_pass http://fine_server;
        proxy_http_version 1.1;
        proxy_set_header Host              $http_host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Fine-Runtime-Port $server_port;
        proxy_set_header Upgrade           $http_upgrade;
        proxy_set_header Connection        $connection_upgrade;
        proxy_read_timeout  3600s;
        proxy_send_timeout  3600s;
        proxy_buffering off;
    }
}
EOF

mv "$tmp_conf" "$CONF_FILE"
