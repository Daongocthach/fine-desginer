# Tính năng thiết kế SCADA (13/10/2026)

Các tính năng dưới đây dùng chung cho Designer, Preview và Runtime. Phần lớn được lưu trong cấu hình widget hoặc màn hình (JSON), nên không cần migration database.

## Popup có tham số (faceplate)

- Popup là Screen `type='POPUP'` cùng project. Nút dùng action `OPEN_POPUP` trỏ tới id screen; `NAVIGATE_SCREEN` chỉ mở PAGE.
- `screen.config.popup` có `title` (tối đa 200 ký tự), `closeOnBackdrop` (mặc định true), `backdropColor` (CSS color), `position` (`'center'` mặc định hoặc `{x,y}` theo tọa độ màn hình đang mở). Mỗi popup có script host riêng; trao đổi dữ liệu qua tag map và biến session.
- Hành động `OPEN_POPUP` có thể mang `config.tagMap`, ánh xạ từ tag id dùng trong popup sang tag id cần hiển thị, kèm `config.tagPrefix` (tuỳ chọn) để gợi ý theo tên. Nhờ vậy một popup thiết kế cho `P101_*` có thể mở cho `P102_*`.
- Designer: tab Thao tác → hành động Mở popup → mục **Tham số popup**. Nhập tiền tố để tự điền theo tên (cùng quy tắc `matchSlotTags` của template), hoặc chọn từng biến.
- Runtime: `usePopupStack` giữ tag map của từng popup đang mở. `applyPopupTagMaps` remap nội dung popup (binding, ghi, script, text template) trong lúc popup mở.
- Server (`hmi-core/popup-params.ts`):
  - `popupInstanceRows` tạo bản remap ảo từ toàn bộ widgets của screen popup đích, dùng để tính tag được đọc/ghi của release và giới hạn ghi.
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
  - Widget của màn hình khung (header, menu, thanh báo động) được vẽ dưới màn hình ở runtime và preview. Designer hiển thị chúng mờ, không chọn được.
  - Chỉ hỗ trợ một cấp: server từ chối khung dùng khung, hoặc màn hình dùng chính nó làm khung.
  - Action Mở popup của màn hình khung dùng chung danh sách screen popup trong project.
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

## Widget đã gộp (chuyển đổi một chiều)

- `TEXT_INPUT`, `NUMERIC_INPUT` → `INPUT`; `IMAGE_CHANGER` → `IMAGE` (đổi ảnh theo giá trị qua `states`); `RADIO_GROUP` → `SELECT`; `CHECKBOX_GROUP`, `DURATION_DISPLAY`, `QUALITY_DISPLAY` → `NUMERIC_VALUE`; `LED`, `INDICATOR` → `ICON` (chấm trạng thái); `GAUGE` → `ICON` dạng đồng hồ; `LINEAR_GAUGE` → `PROGRESS_BAR`.
- Dữ liệu cũ đổi bằng migration `retire_basic_widgets` và khi đọc (`hmi-core/retired-equipment.ts`); id, vị trí, binding và hành động giữ nguyên.

## Nhập liệu vận hành

- `INPUT` (một widget nhập cho chữ và số, `inputType`: `text` | `number`). Kiểu số có `keypad`: `auto` (màn hình cảm ứng), `always` hoặc `never`.
- Bàn phím số trên màn hình hiển thị khoảng cho phép. Giá trị chỉ được ghi khi bấm Ghi và nằm trong min/max; server vẫn kiểm tra giới hạn ghi.

## Báo động, lịch sử và nhật ký (server)

- **Báo động** (`tag_alarms`, `alarm_events`, module `monitoring`):
  - Khai báo theo biến ở tab Dữ liệu → **Báo động & lịch sử**: HIHI/HI/LO/LOLO (ngưỡng + vùng trễ), ON/OFF, EQ/NE, độ trễ, mức ưu tiên 1–4, nội dung.
  - `MonitoringService` (một instance giữ lease) đọc các biến này mỗi giây khi dự án RUNNING, kể cả khi không ai mở màn hình. Nó ghi sự kiện bật/hết và khôi phục trạng thái khi khởi động lại.
  - API: `GET/PUT /api/projects/:id/tags/:tagId/monitoring`, `GET /api/projects/:id/alarms?view=active|history`, `POST .../alarms/ack`. Runtime: `GET /api/runtime/:id/alarms`, `POST /api/runtime/:id/alarms/ack` (role runtime có quyền `alarms.ack`). Tổng quan: `GET /api/projects/:id/monitoring`.
  - Widget `ALARM_LIST` với `source: 'server'`: danh sách, nhấp nháy khi chưa xác nhận, xác nhận từng dòng hoặc tất cả. Tab Cảnh báo của Designer dùng cùng API.
- **Lịch sử** (`tag_samples`):
  - Bật **Lưu lịch sử** theo biến, có ngưỡng thay đổi; giá trị lưu khi thay đổi, tối đa 1 lần/giây, tối thiểu 1 lần/phút.
  - API: `GET /api/projects/:id/tag-history` và `/api/runtime/:id/tag-history` (chỉ biến người xem được đọc). Khoảng có nhiều mẫu hơn `maxPoints` được database gộp theo khung thời gian, mỗi khung giữ giá trị thấp nhất và cao nhất nên đỉnh không mất; chuỗi bắt đầu bằng giá trị đang giữ tại `from`. `raw=true` trả mọi mẫu (tối đa 200 000 mỗi lần) để xuất file.
  - Trend (`REALTIME_TREND`/`AREA_CHART`) có `historyMinutes` để tải lịch sử khi mở.
  - Thanh xem lịch sử (`historyNavigator`, mặc định bật khi có `historyMinutes`): khi chạy, chọn Trực tiếp / 1h / 8h / 24h / 7 ngày hoặc khoảng ngày giờ tùy ý, lùi/tới, thu nhỏ, kéo trên biểu đồ để phóng to một đoạn, xuất CSV dữ liệu gốc của khoảng đang xem.
- **Nhật ký kiểm toán** (`audit_logs`):
  - Ghi lại: ghi biến (designer/runtime/script), đăng nhập (thành công/sai), đăng ký, xuất bản/kích hoạt, chạy/dừng dự án, xác nhận báo động, cấu hình báo động, thay biến toàn dự án.
  - Trang `/audit-logs` dành cho quyền `users.manage`; API `GET /api/audit-logs`, `GET /api/projects/:id/audit-logs`.
- **Bảo mật**:
  - `ALLOW_REGISTRATION` (mặc định tắt ở production; trang đăng nhập ẩn link đăng ký).
  - Khoá đăng nhập 15 phút sau `LOGIN_MAX_FAILURES` lần sai (tài khoản designer). Tài khoản runtime có giới hạn riêng: 5 lần sai trong 15 phút theo mã nhân viên (`RUNTIME_LOGIN_MAX_FAILURES`, hằng số).
  - Trang `/scada-demo` đã được loại bỏ; dùng widget SCADA trong Designer.
- **Lưu trữ**: `HISTORY_RETENTION_DAYS`, `ALARM_RETENTION_DAYS`, `AUDIT_RETENTION_DAYS` (dọn mỗi giờ).
- **Migration**: Prisma `20261020000000_alarms_history_audit` = `database/migrations/036_alarms_history_audit.sql`.
- **Thay biến toàn dự án**: `POST /api/projects/:id/tag-usages/replace` (nút trong Tra cứu biến). Component liên kết có nút cập nhật trên các màn hình khác.

## Giới hạn còn lại

- Lịch sử dùng bảng PostgreSQL thường (không phải TimescaleDB). Với hàng nghìn biến ghi mỗi giây, nên cân nhắc partition hoặc TimescaleDB.
- Báo động chỉ chạy khi dự án RUNNING; dừng dự án sẽ đóng các báo động đang mở.
- Chưa gửi thông báo ra ngoài (email/SMS) và chưa có báo cáo in sẵn.


## Lưu thiết kế màn hình

`ScreenDocument` là dữ liệu thiết kế chính. API `/screens/:id/design` vẫn nhận
widget-list từ Designer/AI để tương thích, nhưng chuyển payload thành document,
lưu revision, rồi dùng chung projection với `/screens/:id/document` để cập nhật
`widgets`, `widget_bindings`, `widget_actions` trong cùng transaction. Widget còn
tồn tại được update tại chỗ để giữ bản dịch; chỉ widget bị loại mới bị xoá.
`designVersion` bảo vệ client widget-list, `revision` bảo vệ client document.
Chuyển đổi từ widget rows khi chưa có document chỉ phục vụ dữ liệu cũ và migration.

Dashboard OPC UA đặc thù được thay bằng `TAG_TABLE` với `rowSource: 'tags'` và phân
trang. Type cũ được chuyển đổi khi đọc/import; URL dashboard cũ mở Designer của
project tương ứng. Các script tạo dự án mẫu dùng widget chuẩn này.
