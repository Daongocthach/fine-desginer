#!/usr/bin/env bash
# Kiểm tra kết nối TCP tới PLC/OPC UA server — KHÔNG dùng ping (nhiều nhà máy chặn ICMP).
#
#   /opt/fine-designer/scripts/check-plc.sh <ip> [cổng ...]
#   ví dụ: check-plc.sh 192.168.1.10 502 4840
#
# Thử từ máy chủ và từ bên trong container server (đúng đường mạng ứng dụng dùng).
# Cổng mặc định: 502 (Modbus TCP) và 4840 (OPC UA).

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FINE_HOME="${FINE_HOME:-$(cd "$SCRIPT_DIR/.." && pwd)}"
# shellcheck source=common.sh
source "$SCRIPT_DIR/common.sh"
set +e

HOST="${1:-}"
[ -n "$HOST" ] || die "Cách dùng: check-plc.sh <ip> [cổng ...]"
shift
PORTS=("$@")
[ "${#PORTS[@]}" -gt 0 ] || PORTS=(502 4840)

for port in "${PORTS[@]}"; do
  if timeout 3 bash -c ">/dev/tcp/$HOST/$port" 2>/dev/null; then
    host_result="MỞ"
  else
    host_result="không kết nối được"
  fi
  container_result="(server chưa chạy)"
  if [ -f "$FINE_HOME/.env" ] && dc ps --status running -q server 2>/dev/null | grep -q .; then
    if dc exec -T server node -e '
      const s = require("net").connect({ host: process.argv[1], port: +process.argv[2], timeout: 3000 });
      s.on("connect", () => { s.destroy(); process.exit(0); });
      s.on("timeout", () => process.exit(1));
      s.on("error", () => process.exit(1));
    ' "$HOST" "$port" >/dev/null 2>&1; then
      container_result="MỞ"
    else
      container_result="không kết nối được"
    fi
  fi
  printf '%-15s cổng %-5s  máy chủ: %-20s container: %s\n' "$HOST" "$port" "$host_result" "$container_result"
done

cat <<'EOF'

Ghi chú:
- "máy chủ MỞ" nhưng "container không kết nối được": kiểm tra FINE_DOCKER_SUBNET trùng dải mạng
  nhà máy, hoặc firewall của máy chủ chặn forward từ Docker.
- Cả hai đều không được: sai IP/cổng, PLC tắt, khác VLAN, hoặc firewall OT chặn.
- Ping không trả lời KHÔNG có nghĩa là mất kết nối; hãy tin kết quả TCP ở trên.
- Còn cần IP nằm trong MODBUS_ALLOWED_HOSTS / OPC_UA_ALLOWED_HOSTS của .env.
EOF
