# Tính năng thiết kế SCADA (13/10/2026)

Các tính năng dưới đây dùng chung cho Designer, Preview và Runtime. Phần lớn được lưu trong cấu hình widget hoặc màn hình (JSON), nên không cần migration database.

## Popup có tham số (faceplate)

- Hành động `OPEN_POPUP` có thể mang `config.tagMap`, ánh xạ từ tag id dùng trong popup sang tag id cần hiển thị, kèm `config.tagPrefix` (tuỳ chọn) để gợi ý theo tên. Nhờ vậy một popup thiết kế cho `P101_*` có thể mở cho `P102_*`.
- Designer: tab Thao tác → hành động Mở popup → mục **Tham số popup**. Nhập tiền tố để tự điền theo tên (cùng quy tắc `matchSlotTags` của template), hoặc chọn từng biến.
- Runtime: `usePopupStack` giữ tag map của từng popup đang mở. `applyPopupTagMaps` remap nội dung popup (binding, ghi, script, text template) trong lúc popup mở.
- Server (`hmi-core/popup-params.ts`):
  - `popupInstanceRows` / `framePopupInstanceRows` tạo bản remap ảo, dùng để tính tag được đọc/ghi của release, quyền theo vai trò runtime và giới hạn ghi.
  - Lưu màn hình sẽ kiểm tra tag đích phải thuộc dự án.
  - Import gói sẽ remap cả khoá của `tagMap`.

## Animation động và công thức nhiều biến

- Mọi widget đều bind được `blink`, `opacity`, `moveX`, `moveY` (px), `rotate` (độ) và `scale` (hệ số). Các thuộc tính này chỉ áp dụng khi chạy (preview/runtime) để khung chọn trong Designer luôn khớp hình học thiết kế. Code nằm ở `widget-motion.utils.ts`, CSS `.hmi-blink`.
- Hình chữ nhật, elip và tam giác bind được `fill`, `stroke`, `fillLevel` (0–100, `fillDirection: 'right'` để đổ ngang) và `fillLevelColor`. Đường thẳng bind được `stroke` và `strokeWidth`.
- Công thức binding:
  - Khai báo bằng `transform.formula` + `transform.formulaTags` (tên biến → tag id), ví dụ `value && !a`.
  - Công thức chạy trước hệ số và quy tắc, dùng ngôn ngữ biểu thức giới hạn (bản sao `hmi-core/expr.ts`).
  - Converter lưu tag phụ vào `meta.formulaTagIds` để release và runtime cho phép đọc.

## Màn hình khung (master) và co giãn runtime

- `screen.config.masterScreenId`:
  - Widget của màn hình khung (header, menu, thanh báo động, popup dùng chung) được vẽ dưới màn hình ở runtime và preview. Designer hiển thị chúng mờ, không chọn được.
  - Chỉ hỗ trợ một cấp: server từ chối khung dùng khung, hoặc màn hình dùng chính nó làm khung.
  - Popup của màn hình khung xuất hiện trong danh sách Mở popup.
- `screen.config.scaleMode`:
  - Các giá trị: `fit` (mặc định), `fitWidth`, `stretch`, `none`. Tham số URL `?scale=` ghi đè cài đặt.
  - Code nằm ở `ScaledStage` và `runtime-stage.utils.ts`.

## Tra cứu biến

- API `GET /api/projects/:projectId/tag-usages` trả về `usages`, `broken` (tham chiếu tới tag không còn tồn tại) và `unusedTagIds`.
- Designer: nút **Tra cứu biến** trên header.
  - Xem biến được dùng ở đâu; bấm để chọn widget hoặc mở màn hình chứa nó.
  - Xem liên kết hỏng và biến chưa dùng.
  - Thay biến trên màn hình đang mở (hoàn tác được).

## Component liên kết

- Widget chèn từ component đã lưu mang `config.symbolInstance` (`id` bản chèn, `symbolId`, `revision`, `local`, `slotTags`).
- Khi component được lưu phiên bản mới, inspector của bản chèn cho phép **Cập nhật** (một bản hoặc tất cả trên màn hình) hoặc **Tách liên kết**.
  - Cập nhật dựng lại bản chèn tại chỗ, giữ biến, vị trí, parent và id widget.
  - Chỉnh sửa tay bên trong bản chèn sẽ bị thay.
- Dán (paste) một bản chèn sẽ tạo bản chèn mới.

## Nhập liệu vận hành

- `NUMERIC_INPUT` có `keypad`: `auto` (màn hình cảm ứng), `always` hoặc `never`.
- Bàn phím số trên màn hình hiển thị khoảng cho phép. Giá trị chỉ được ghi khi bấm Ghi và nằm trong min/max; server vẫn kiểm tra giới hạn ghi.

## Chưa có

- Alarm engine và historian phía server. Widget alarm và trend vẫn đọc tag JSON hoặc bộ nhớ trình duyệt.
- Cập nhật component liên kết trên mọi màn hình cùng lúc: hiện mỗi màn hình được cập nhật khi mở.
- Thay biến hàng loạt trên nhiều màn hình: hiện thay theo từng màn hình.
