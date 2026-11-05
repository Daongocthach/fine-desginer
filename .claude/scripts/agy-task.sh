#!/bin/zsh
# Giao một việc cho Antigravity (AGY) chạy headless trong repo này.
#   .claude/scripts/agy-task.sh <file-brief> <tiền-tố-log> [conversation-id-để-làm-tiếp]
# Kết quả: <tiền-tố-log>.json (status, conversation_id, response) và <tiền-tố-log>.err.
# AGY chạy --mode auto --dangerously-skip-permissions (theo lựa chọn của người dùng),
# nên brief luôn được nối thêm các điều cấm bên dưới.
set -u
root="${0:A:h:h:h}"
brief="$1"; log="$2"; conv="${3:-}"
cd "$root" || exit 1
rules='

QUY TẮC BẮT BUỘC (Claude giao việc):
- Làm đúng phạm vi brief; đọc AGENTS.md + AGENTS.md của package trước khi sửa.
- KHÔNG git commit/push/reset/checkout/stash, KHÔNG rm/xóa file ngoài phạm vi brief, KHÔNG npm install/cài package,
  KHÔNG reset/seed database, KHÔNG sửa .env, KHÔNG sửa dist/ bằng tay.
- Chỉ chạy lệnh kiểm tra (vitest/jest, tsc, eslint, build) và lệnh chỉ đọc.
- Kết thúc bằng báo cáo: file đã đổi, kết quả từng lệnh kiểm tra, việc còn dang dở.'
args=(-p "$(cat "$brief")$rules" --mode auto --dangerously-skip-permissions --output-format json --print-timeout 0s)
[ -n "$conv" ] && args+=(--conversation "$conv")
agy "${args[@]}" >"$log.json" 2>"$log.err"
code=$?
python3 - "$log.json" <<'EOF' || tail -c 2000 "$log.err"
import json, sys
d = json.load(open(sys.argv[1]))
print('status:', d.get('status'), '| conversation:', d.get('conversation_id'), '| seconds:', round(d.get('duration_seconds') or 0))
if d.get('denied_actions'): print('denied:', d['denied_actions'])
print(d.get('response', '')[-6000:])
EOF
exit $code
