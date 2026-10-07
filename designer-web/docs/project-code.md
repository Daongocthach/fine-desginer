# HTML và script của dự án

## Cách sử dụng

Trong Designer, mở Code để tạo asset HTML/SCRIPT và lưu. Chọn widget, cấu hình HTML hoặc script asset, tên hàm export và event trong property panel. HTML inline trên widget (`config.htmlSource`, tên file `htmlFileName`) được ưu tiên hơn HTML asset liên kết.

HTML thay nội dung hiển thị của widget; chỉ liên kết script thì giữ renderer thông thường và thêm hành vi. Script là JavaScript ES module:

```js
export function main(ctx) {
  ctx.setText(`Temperature: ${ctx.values.value ?? '—'}`)
}
```

| API                      | Ý nghĩa                                                                       |
| ------------------------ | ----------------------------------------------------------------------------- |
| `ctx.values`             | Bản sao giá trị binding đã resolve                                            |
| `ctx.event`              | Event và dữ liệu input nếu có                                                 |
| `ctx.setText(text)`      | Cập nhật text, giới hạn 10.000 ký tự; với HTML thay nội dung root             |
| `ctx.navigate(screenId)` | Gửi yêu cầu chuyển màn hình cho parent; parent chỉ xử lý khi runtime được bật |

Event gồm onLoad, onClick, onChange. `data-value="value"` trong HTML nhận text từ binding tương ứng. Function picker gợi ý named export; hàm phải thực sự được export.

## Hành vi sandbox thực tế

Nguồn là [LinkedCodeWidget](../src/features/project-code/components/LinkedCodeWidget.tsx) và [sandbox-document.utils.ts](../src/features/project-code/utils/sandbox-document.utils.ts).

Iframe dùng `sandbox="allow-scripts"`, không có allow-same-origin nên không được truy cập trực tiếp DOM parent theo cùng origin. Script asset liên kết chỉ được truyền vào frame khi prop runtime bật (preview/runtime).

Tuy nhiên HTML được parse rồi các thẻ script được tạo lại để thực thi. Inline handler không bị loại bỏ toàn bộ; CSP cho phép script inline/eval, nguồn HTTP/HTTPS/blob/data và `connect-src` HTTP/HTTPS/data/blob. Vì vậy không thể coi HTML là nội dung tĩnh hoặc sandbox là cơ chế chặn mạng, kể cả khi script asset liên kết bị tắt trong Designer. CORS và các hạn chế của trình duyệt vẫn áp dụng.

Iframe/object/embed/base bị loại bỏ khi dựng HTML; frame-src/object-src/form-action bị chặn. Bridge ctx không cung cấp API write tag hay access token của parent. Không có quota CPU cho script, nên code vòng lặp vô hạn vẫn có thể gây treo hoặc tốn tài nguyên.

Đây là mô tả implementation hiện tại, khác với validator template/CSS của hmi-core ở backend.

## Lưu, đổi tên và xóa

Asset tham chiếu bằng ID nên đổi tên không làm mất link. Update dùng revision và kiểm tra usage; stale revision bị từ chối. Xóa bị chặn nếu còn tham chiếu đã lưu. Tham chiếu chưa autosave có thể trở nên không hợp lệ; cần sửa link khi lưu bị lỗi hoặc widget báo missing asset.

HTML inline giới hạn 100.000 ký tự, tên file 150 ký tự. Code asset là tài nguyên project. Export JSON màn hình không thay thế project package; dùng [export/import release](../../docs/releases-runtime.md) để chuyển cả dự án và xem cảnh báo ID trong code.

API `/api/projects/:projectId/code`: GET cần VIEW; POST, PATCH `/:id`, DELETE `/:id` cần EDIT. PATCH kèm revision; kind không đổi. Schema được cài qua toàn bộ chuỗi Prisma migration, không cần chạy riêng seed để bật code assets.
