# Bộ bài đo AI design agent

Chạy 20 yêu cầu tiếng Việt (`prompts.json`) trên màn hình trống, ghi số liệu + ảnh render để so sánh mỗi lần sửa agent. Không bao giờ apply/publish đề xuất.

## Điều kiện

- PostgreSQL local (`DATABASE_URL` trong `designer-server/.env`) và 9Router chạy (`AI_BASE_URL`).
- Muốn có ảnh: web dev server chạy (`AI_RENDER_WEB_URL`, mặc định http://localhost:5173) và Playwright Chromium. Thiếu thì bỏ qua ảnh, vẫn có số liệu.
- Script tự tắt OPC UA simulator và release worker để không đụng server dev đang chạy.

## Chạy

```bash
cd designer-server
npm run agent:eval -- --only single-header          # 1 case
npm run agent:eval                                    # cả bộ
npm run agent:eval -- --repeat 3 --concurrency 2 --model kr/claude-opus-5
npm run agent:eval -- --compare scripts/agent-eval/results/<run cũ>   # chạy xong in delta so với run cũ
npm run agent:eval -- --compare <dirA> --with <dirB>                  # chỉ so hai run đã có, không chạy
```

Cờ: `--only id,id` · `--repeat n` · `--concurrency n` (mặc định 1) · `--model` (mặc định model của 9Router/`AI_MODEL`) · `--project <id>` · `--user <username>` · `--out <dir>`.

Không có `--project` thì dùng (hoặc tạo) project tên `agent-eval`, chủ là user ADMIN đầu tiên. Script tạo sẵn datasource nội bộ `agent-eval-internal` với 2 tag `Tank1_Level`, `Pump1_Speed` (cho 2 case có nêu tên tag). Mỗi case tạo một màn hình PAGE trống `eval_*`, cuối lần chạy xóa hết các màn hình đó (kèm hội thoại).

## Kết quả

`results/<timestamp>/` (đã `.gitignore`): `results.json`, `report.md`, `<case>-<run>.png`, `compare.md` (khi dùng `--compare`).

Cột trong `report.md`:

- **ok**: `yes` có đề xuất thiết kế; `answer` agent chỉ trả lời chữ (không có widget, coi là kém); `ERR` lỗi (xem mục Errors).
- **time**: giây cả yêu cầu. **model/tool steps**: số lần gọi model / số bước tool agent chạy.
- **widgets**: số widget trong đề xuất. **lint**: điểm `lintScreen` 0-100; cột cuối liệt kê rule bị phạm (overlap, out-of-bounds, grid...).
- **expectations**: số kiểm tra đạt/tổng (`minWidgets`, `types` với `A|B` = một trong các loại, `noTags` = không binding/tạo tag, `bindsTags`); liệt kê cái trượt.

Dòng Average chỉ tính các case ok. Điểm lint cao mà widget ít/expectation trượt nghĩa là màn hình "sạch nhưng nghèo" — luôn xem ảnh PNG. Dùng `--repeat 3` để giảm nhiễu vì model không tất định.

## Thêm case

Thêm vào `prompts.json`: `{id, prompt, screen:{width,height}, expect:{minWidgets?, types?, noTags?, bindsTags?}}`. Logic kiểm tra ở `checks.ts`, định dạng báo cáo ở `report.ts`; test thuần: `npm test -- --rootDir . scripts/agent-eval`.
