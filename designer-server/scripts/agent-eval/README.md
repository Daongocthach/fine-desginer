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

## Màn hình nhà máy A2410028 (theo factory.html)

Hai màn hình trong project `agent-eval`, dùng chung dữ liệu line/máy và 132 tag SIMULATOR trong `agent-eval-sim` (68 tag máy/line + 64 tag khớp robot) (`factory-plant.ts`):

- `DanhSach_May_Xuong_A2410028`: danh sách máy theo line (`build-factory-lines.ts`).
- `NhaMay_A2410028_3D`: sơ đồ 3D + panel line (`build-factory-3d.ts`; `--machine-labels` để hiện tên máy trên 3D).

Model 3D là cảnh three.js của factory.html xuất ra GLB (giữ instancing), không phải dựng lại bằng khối:

```bash
# 1. Bản sao factory.html + models/ (line.glb, line_lo.glb, irb2600.glb, fanuc.glb, line.json, robots*.json) vào một thư mục,
#    sửa factory.html:
#    - thêm `import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';`
#    - trước </script> cuối: `window.__plant = { scene, camera, controls, THREE, GLTFExporter };`
#    - trong assignLOD(): `const want = cells.map((c) => window.__lod ?? (c.name === selectedLine || ...));`
python3 -m http.server 8765 --bind 127.0.0.1          # trong thư mục đó
# 2. Xuất (GLB + chuyển động robot), lưu thành model của project, dựng màn hình
node scripts/agent-eval/export-factory-glb.cjs /tmp/plant.glb scripts/agent-eval/factory-robots.json
npx ts-node --transpile-only scripts/agent-eval/store-model.ts /tmp/plant.glb VCAST_Plant_A2410028.glb --replace
npx ts-node --transpile-only scripts/agent-eval/build-factory-3d.ts
npx ts-node --transpile-only scripts/agent-eval/build-factory-lines.ts
```

- Line xuất bản chi tiết (`window.__lod = 'hi'`), không lấy bản LOD xa `line_lo.glb`.
- Robot chuyển động: mỗi robot là chuỗi khớp `ROBOT_L<n>_<k>_J1…J6` (xuất ở tư thế CAD, mọi khớp 0°). `factory-robots.json` giữ pivot/trục (toạ độ model) và keyframes góc của chu trình gắp–đặt trong factory.html (bàn → OP2/OP4 → OP3/OP5 → bàn, chu kỳ 11,2 s); J4/J6 luôn 0 nên chỉ J1, J2, J3, J5 có tag. `build-factory-3d.ts` tạo tag SIMULATOR `keyframes` tên theo khớp (`ROBOT_L1_1_J2`), đặt pivot/axis cho part và bind `angle` (motionTime 0,25 s). Chu trình nào quay J1 trọn vòng thì một đoạn được cho đi đường dài để tháo vòng (như robot thật có giới hạn J1), tránh tag nhảy 360° mỗi chu kỳ.
- Robot luôn chạy chu trình, không dừng theo trạng thái máy (tag mô phỏng độc lập). Màu trạng thái máy trên 3D là màu lúc xuất (trạng thái sống nằm ở panel và nhãn). Chạy qua localhost vì Chromium chặn fetch model khi trang nội mạng bị chặn/route lại.
