# AGENTS.md — FineDesign

Hướng dẫn chung cho AI coding agents làm việc trong workspace `fine-design`.

Các thư mục chính có hướng dẫn riêng:

- Frontend: `designer-web/AGENTS.md`.
- Backend: `designer-server/AGENTS.md`.
- Database SQL và tài liệu schema: `database/AGENTS.md`.
- OPC UA simulator: `opcua-simulator/AGENTS.md`.

Bản đồ "tính năng → file": `CODEMAP.md`. Đọc nó trước khi tìm kiếm rộng.

Khi làm trong một thư mục con, áp dụng cả file này và `AGENTS.md` gần source nhất. Hướng dẫn ở file con được ưu tiên cho các chi tiết thuộc package đó.

## Tổng quan kiến trúc

FineDesign là ứng dụng Web SCADA/HMI gồm:

- `designer-web/`: React + TypeScript + Vite + Tailwind CSS + shadcn/ui.
- `designer-server/`: NestJS + Prisma.
- `database/`: PostgreSQL migrations, seed và tài liệu thiết kế.
- `opcua-simulator/`: OPC UA server độc lập cho dev/test (node-opcua, pnpm riêng).
- `deploy/native/`: **bộ cài chính thức** 1-click không cần Docker (Windows `.exe`, Linux `.run`, cập nhật code nhanh `build-update.sh` và xuất/ghi đè dữ liệu `export-data.sh` → `NHAP-DU-LIEU.bat`). Xem `docs/native-deployment.md`. *(Lưu ý: `deploy/site/` là bộ cài Docker cũ, không dùng cho máy Windows cài bản `.exe`.)*

Luồng chính:

```text
React page/feature
→ frontend API wrapper
→ NestJS controller/DTO/service
→ Prisma
→ PostgreSQL
```

Ngoại lệ: tài khoản runtime nằm trong schema riêng `proj_<id>` của từng dự án, truy cập bằng raw SQL qua `RuntimeStore` (`designer-server/src/modules/runtime-store/`), không qua model Prisma. Giá trị tag live nằm trong bộ nhớ của server; giá trị hiện tại của biến nội bộ nằm trong bảng `internal_variable_values`.

## Source of truth và phạm vi thay đổi

1. Đọc file mục tiêu, cấu hình thực thi và các file lân cận trước khi sửa. Source/config hiện tại được ưu tiên hơn tài liệu cũ.
2. Giữ thay đổi đúng phạm vi yêu cầu; không refactor phần không liên quan.
3. Giữ nguyên thay đổi đang làm dở của người dùng. Không revert, ghi đè, stage hoặc commit nếu chưa được yêu cầu.
4. Không sửa file sinh tự động như `dist/`, `node_modules/`, `*.tsbuildinfo` hoặc Prisma Client generated code. Không sửa tay `dist/`; `dist/` chỉ được cập nhật qua `npm run build`.
5. **Build lại sau mỗi lần sửa Frontend.** `designer-web/dist/` đang được host ra link ngoài qua Cloudflare, nên sau **mọi** thay đổi trong `designer-web/` phải chạy `npm run build` ngay trong `designer-web/` của repo này (không build ở bản sao) để bản host được cập nhật. Build lỗi thì sửa cho tới khi build pass, hoặc báo rõ cho người dùng. Chi tiết tại `designer-web/AGENTS.md` mục Verification.
6. Không đọc ra câu trả lời, commit hoặc ghi log secret từ `.env`. Khi thêm cấu hình, cập nhật `.env.example` bằng giá trị mẫu an toàn.
7. Không tự ý commit, push, deploy, publish hoặc thay đổi hệ thống production.
8. Không xóa dữ liệu, reset database, chạy seed hoặc thao tác phá hủy trên môi trường chưa xác định.
9. **Không file source nào quá 500 dòng** (không tính dòng trống/comment), ESLint `max-lines` cảnh báo ở cả web và server. Tách logic khỏi giao diện: component chỉ render, logic vào hook/utils/service. Chi tiết trong `AGENTS.md` của từng package.
10. Đối với Frontend (`designer-web/`), khi dựng mới hoặc chỉnh sửa giao diện, luôn ưu tiên sử dụng hệ thống component **shadcn/ui** và **Tailwind CSS** (chi tiết tại `designer-web/AGENTS.md`).

## Thay đổi xuyên package

Khi thay đổi API contract hoặc database schema, lần theo toàn bộ luồng bị ảnh hưởng:

- Request/response type và API wrapper ở frontend.
- Controller, DTO, validation và service ở backend.
- Prisma schema/migration và tài liệu database khi phù hợp.
- Auth, role và project permission liên quan.

Không coi thay đổi full-stack là hoàn thành nếu tên field, status code, nullable behavior hoặc xử lý lỗi chưa khớp giữa hai phía.

## Cách làm việc

1. Xác định package và luồng code liên quan.
2. Nêu giả định nếu yêu cầu thiếu chi tiết nhưng vẫn có thể tiến hành an toàn.
3. Thực hiện thay đổi nhỏ nhất giải quyết đúng yêu cầu.
4. Chạy kiểm tra theo `AGENTS.md` của package đã sửa.
5. Báo cáo ngắn gọn file đã đổi, kiểm tra đã chạy và giới hạn/rủi ro còn lại.

Nếu không thể chạy một bước kiểm tra, nói rõ bước nào chưa chạy và lý do; không suy đoán rằng nó đã pass.

## Dựng/sửa màn hình của project không qua Designer UI

Khi agent cần đọc/ghi thiết kế một màn hình (ví dụ MCP `fine-design` không kết nối được), dùng tool `screen:doc` trong `designer-server/` thay vì `UPDATE screen_documents` bằng SQL:

```bash
cd designer-server
npm run screen:doc -- get <screen> --out doc.json          # <screen> = id hoặc tên màn hình (+ --project <id> nếu trùng tên)
npm run screen:doc -- put <screen> doc.json                 # ghi lại cả document; revision trong file phải là revision đang lưu
npm run screen:doc -- set-html <screen> <widget> page.html --minify [--dry-run] [--save-html out.html]
```

- Tool gọi `DocumentsService.save` như Designer: validate, tăng `revision` **và** `screens.design_version`, đồng bộ bảng `widgets`. Sửa SQL trực tiếp bỏ qua những bước này; tab Designer đang mở bản cũ sẽ lưu đè mất thay đổi.
- `set-html` thay `htmlSource` của một widget HTML: minify CSS/JS, kiểm tra giới hạn 100.000 ký tự, quét tên tag (`fine.subscribe/readTag/writeTag`, `data-tag`) và gán `htmlTagRefs` theo tag của project. Kết quả in ra tag thiếu/trùng tên.
- Conflict (`REVISION_CONFLICT`): chạy `get` lại rồi làm lại thay đổi trên bản mới.
- Runtime chỉ chạy bản đã publish: ghi xong phải Publish trong Designer.

## Import model 3D vào project không qua Designer UI

Khi agent cần thêm file 3D (GLB/STL/OBJ/STEP/IGES/BREP) vào project mà không upload qua UI, dùng tool `model:import` trong `designer-server/` thay vì chép tay vào `uploads/` và `INSERT project_assets`:

```bash
cd designer-server
npm run model:import -- <projectId> <file.glb> [--name "Tên hiển thị.glb"] [--dry-run]
```

- Tool gọi `ModelAssetsService.store` như upload qua UI: validate/chuyển đổi, lưu file vào `uploads/projects/<projectId>/assets/`, tạo bản ghi `project_assets` (`kind: MODEL3D`) và sinh `<assetId>.parts.json`.
- `--dry-run` chỉ validate file và đếm part, không ghi DB hay đĩa.
- Kết quả in JSON gồm `assetId`, `url`, `partCount`, `meshCount` và danh sách tên part mẫu.
