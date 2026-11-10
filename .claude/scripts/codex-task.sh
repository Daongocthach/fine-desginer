#!/bin/zsh
# Giao một việc cho Codex chạy headless trong repo này.
#   .claude/scripts/codex-task.sh <file-brief> <tiền-tố-log> [session-id-để-làm-tiếp]
# Kết quả: <tiền-tố-log>.jsonl (sự kiện), <tiền-tố-log>.md (báo cáo cuối), <tiền-tố-log>.err.
set -u
root="${0:A:h:h:h}"
brief="$1"; log="$2"; sess="${3:-}"
cd "$root" || exit 1
rules='

QUY TẮC BẮT BUỘC (Claude giao việc):
- Làm đúng phạm vi brief; đọc AGENTS.md + AGENTS.md của package trước khi sửa.
- Repo đang có thay đổi chưa commit của người khác: giữ nguyên chúng, chỉ thêm phần của mình.
- KHÔNG git commit/push/reset/checkout/stash, KHÔNG rm/xóa file ngoài phạm vi brief, KHÔNG npm install/cài package,
  KHÔNG reset/seed database, KHÔNG sửa .env, KHÔNG sửa dist/ bằng tay.
- Chỉ chạy lệnh kiểm tra (vitest/jest, tsc, eslint, build) và lệnh chỉ đọc.
- Kết thúc bằng báo cáo: file đã đổi, kết quả từng lệnh kiểm tra, việc còn dang dở.'
prompt="$(cat "$brief")$rules"
common=(--json -o "$log.md" -s workspace-write -c 'approval_policy="never"' --skip-git-repo-check)
if [ -n "$sess" ]; then
  codex exec resume "${common[@]}" "$sess" "$prompt" </dev/null >"$log.jsonl" 2>"$log.err"
else
  codex exec "${common[@]}" "$prompt" </dev/null >"$log.jsonl" 2>"$log.err"
fi
code=$?
python3 - "$log.jsonl" <<'EOF'
import json, sys
tid = None
for line in open(sys.argv[1]):
    try: e = json.loads(line)
    except Exception: continue
    tid = tid or e.get('thread_id') or e.get('session_id')
print('session:', tid)
EOF
tail -c 6000 "$log.md" 2>/dev/null || tail -c 2000 "$log.err"
exit $code
