# Plan: Popup = Screen (bỏ POPUP widget)

Trạng thái: **đã làm xong** (2026-11-14). Popup có `config.popup.title` hiện thanh tiêu đề 40px + nút X như widget cũ.

## Mục tiêu

Popup chỉ còn một khái niệm: **Screen `type = 'POPUP'`**. Bỏ widget `POPUP` và mọi
nhánh xử lý riêng của nó. Popup được dùng lại toàn bộ pipeline của screen (editor,
collaboration, agent, localization, thumbnail, release snapshot, renderer).

## Quyết định mặc định (cho 4 câu hỏi mở)

| # | Vấn đề | Chọn |
|---|--------|------|
| 1 | State chia sẻ với screen cha | Popup **dùng chung script host của màn mở nó** (script của màn cha gọi `ctx.widget('<tên widget trong popup>')` được; event của screen popup chạy trong host đó). Faceplate vẫn truyền tag qua `tagMap`. |
| 2 | Vị trí popup | `screen.config.popup.position`: `'center'` (mặc định) \| `{ x, y }` theo toạ độ của screen đang mở. |
| 3 | Popup chồng nhau | Giữ `usePopupStack` (tối đa 8). Render **mọi** popup trong stack, popup trên cùng mới nhận click backdrop. Luôn modal. |
| 4 | Agent | Tool tạo popup = tạo Screen POPUP + gắn action `OPEN_POPUP` vào nút. Xoá `POPUP` khỏi catalog widget. |

Các thuộc tính của POPUP widget chuyển sang `screen.config.popup`:
`title`, `closeOnBackdrop` (mặc định true), `backdropColor`, `position`.

## Phase 1 — Server (Codex)

1. `hmi-core/popup-params.ts`: `popupInstanceRows` lấy content từ **widgets của screen
   đích** (`widgetsByScreen[target]`) thay cho `descendants()` của POPUP widget.
   Xoá `framePopupInstanceRows` + `masterScreenIdOf` (nếu không còn ai dùng).
   → Sửa luôn lỗi: faceplate dạng Screen POPUP chưa được tính tag read/write trong release.
2. `release-snapshot.ts`, `runtime-publication.service.ts`: gọi API mới.
3. `documents.service.ts`: bỏ nhánh "popup của master screen là widget". Target
   `OPEN_POPUP` phải là screen `POPUP` cùng project; `NAVIGATE_SCREEN` không được trỏ vào screen `POPUP`.
4. `widgets.service.ts`: bỏ `assertPopupBounds`, `visible` mặc định cho POPUP; từ chối tạo type `POPUP`.
5. `document-projection.ts`, `legacy-converter.ts`, `legacy-convert-helpers.ts`: bỏ variant `popup`/type `POPUP`
   (legacy POPUP → chuyển thành screen ở bước migration, không convert thành container).
6. `screens` DTO/service: validate `config.popup` (title ≤200, backdropColor color, position).
7. Designer agent: bỏ `POPUP` khỏi `agent-tool-widgets`, `agent-tool-data`, `widget-config*`, `screen-lint`,
   `fit-layout`, `auto-layout`; sửa câu "dialog → POPUP + POPUP_BUTTON" thành "dialog → create a POPUP screen, then an OPEN_POPUP action". MCP descriptors tương ứng.
8. Migration DB: xoá `widget_definitions` type `POPUP` (Prisma migration + `database/migrations/0xx`).
9. Seed: `prisma/seed.ts` dòng ~169 (định nghĩa POPUP) và ~1477 (screen demo) → chuyển sang Screen POPUP.
10. Tests: cập nhật spec liên quan (~21 file spec/test có `POPUP`), thêm test faceplate Screen POPUP trong release.

## Phase 2 — Web (AGY / subagent)

1. Runtime: `RuntimeShell.tsx` bỏ `activePopupIsWidget`; luôn dùng popup screen.
   `RuntimePopupDialog` → render **stack** (mỗi tầng một overlay, z-index tăng dần), đọc `config.popup`
   (title, backdrop, closeOnBackdrop, position). Lấy widgets đã remap theo `tagMap` như hiện tại.
2. `RuntimeWidgetCanvas.tsx`: bỏ `popupStack`, `popupOwners`, backdrop của widget popup.
3. `PreviewPage.tsx`: giống RuntimeShell.
4. Designer: bỏ POPUP khỏi palette/constants, `DesignerCanvas`, `DesignerLayersPanel`, clipboard/arrange/drop utils,
   layout templates. Inspector của screen POPUP: thêm nhóm "Popup" (title, backdrop, closeOnBackdrop, position).
5. Action editor `OPEN_POPUP`: picker chỉ liệt kê screen `POPUP`; `NAVIGATE_SCREEN` ẩn screen `POPUP`.
   Danh sách screen: icon/nhãn riêng cho popup.
6. `popup-params.utils.ts`: đồng bộ với bản server.
7. Xoá i18n key của widget POPUP, thêm key nhóm Popup (en/vi/zh).
8. `npm run build` + vitest.

## Phase 3 — Dữ liệu demo

- Script một lần `scripts/migrate-popup-widgets.mjs` (qua HTTP, idempotent): mỗi POPUP widget →
  Screen POPUP (kích thước = widget, con re-parent với toạ độ tương đối), đổi `target` của mọi
  `OPEN_POPUP` sang screen id mới, xoá widget cũ. Chạy cho project demo.
- `scripts/scada-system/sc-add-product-popup.mjs` hiện tự dựng popup bằng widget ẩn → viết lại thành Screen POPUP (tuỳ chọn).

## Thứ tự & rủi ro

- Phase 1 và 2 song song được nếu chốt trước **contract** `screen.config.popup` (bảng trên).
- Working tree đang có thay đổi chưa commit ở `screens.service.ts`, `screen-collaboration*`,
  `WidgetRenderer.tsx`, `widgets/types` — commit/stash trước khi giao việc để tránh đụng.
- Rule 500 dòng: `RuntimeShell.tsx`, `RuntimeWidgetCanvas.tsx` gần ngưỡng → tách popup layer ra component riêng.
- Định nghĩa xong: không còn chuỗi `'POPUP'` nào ám chỉ widget (`grep`), build + test xanh cả 2 package,
  demo mở faceplate popup (có tagMap) và popup lồng popup chạy đúng trên runtime.
