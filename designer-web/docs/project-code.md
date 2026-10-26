# HTML và script của dự án

## Cách sử dụng

Trong Designer, mở Code để tạo asset HTML/SCRIPT và lưu. Script được gắn qua tab **Sự kiện** bằng hành động "Chạy script" (`RUN_SCRIPT`: asset, hàm export, `args`, `readTagIds`, `writeTagIds`), trên sự kiện của widget, màn hình hoặc dự án. HTML viết inline trên widget (`config.htmlSource`, tên file `htmlFileName`); HTML asset liên kết chỉ còn cho widget cũ, mở editor sẽ chép HTML vào inline. Khóa cũ `scriptAssetId`/`scriptFunction`/`scriptEvent` trên widget được chuyển một chiều thành hành động `RUN_SCRIPT`.

Script là JavaScript ES module:

```js
export function main(ctx) {
  ctx.setText(`Temperature: ${ctx.values.value ?? '—'}`)
}
```

| API                                    | Ý nghĩa                                                                      |
| -------------------------------------- | ---------------------------------------------------------------------------- |
| `ctx.event`, `ctx.args`                | Sự kiện (kèm dữ liệu input nếu có) và tham số của hành động                  |
| `ctx.values`                           | Bản sao giá trị binding đã resolve                                           |
| `ctx.widget`, `ctx.screen`             | Thông tin widget/màn hình phát sự kiện                                       |
| `ctx.readTag(id)`                      | Giá trị tag trong `readTagIds`/`writeTagIds` của hành động                   |
| `ctx.writeTag(id, value)`              | Async; chỉ tag trong `writeTagIds`, chỉ khi chạy thật; server vẫn kiểm quyền ghi |
| `ctx.getVar(name)`, `ctx.setVar(name, value)` | Đọc/ghi biến nội bộ (async)                                           |
| `ctx.setText(text)`                    | Cập nhật text, giới hạn 10.000 ký tự; với HTML thay nội dung root            |
| `ctx.navigate(screenId)`, `ctx.openPopup(id)`, `ctx.closePopup()` | Gửi yêu cầu điều hướng/popup cho parent           |
| `ctx.log(...)`                         | Ghi ra Script console                                                        |

Sự kiện widget: `CLICK`, `LOAD`, `VALUE_CHANGE`, `INPUT_CHANGE`, `TIMER`. Sự kiện màn hình: `SCREEN_OPEN`, `SCREEN_CLOSE`, `TIMER`. Sự kiện dự án: `RUNTIME_START`, `TAG_CHANGE`. Handler của màn hình/dự án lưu ở `/api/projects/:projectId/event-handlers` (GET cần VIEW; ghi cần EDIT). `data-value="value"` trong HTML nhận text từ binding tương ứng. Function picker gợi ý named export; hàm phải thực sự được export.

## Hành vi sandbox thực tế

Nguồn: [ScriptHost](../src/features/project-code/components/ScriptHost.tsx), [script-host.ts](../src/features/project-code/script-host/script-host.ts), [script-host-document.utils.ts](../src/features/project-code/utils/script-host-document.utils.ts), [LinkedCodeWidget](../src/features/project-code/components/LinkedCodeWidget.tsx) và [sandbox-document.utils.ts](../src/features/project-code/utils/sandbox-document.utils.ts).

Script chạy trong một iframe ẩn (script host) cho mỗi màn hình, tạo ở lần chạy đầu và được `ScriptRuntime` gắn trong preview và runtime. Trên canvas thiết kế script không chạy; `ScriptTestRunPanel` cho chạy thử ở chế độ mock. Mỗi lần chạy có timeout 10 giây; frame bị treo quá 30 giây (ví dụ vòng lặp vô hạn) được tạo lại. Ngoài ra không có giới hạn CPU chi tiết hơn.

Chỉ widget HTML có frame riêng. Iframe dùng `sandbox="allow-scripts"`, không có allow-same-origin nên không truy cập trực tiếp DOM parent. HTML được parse rồi các thẻ script được tạo lại để thực thi. Inline handler không bị loại bỏ toàn bộ; CSP dùng chung (`CODE_FRAME_CSP`) cho phép script inline/eval, nguồn HTTP/HTTPS/blob/data và `connect-src` HTTP/HTTPS/data/blob. Vì vậy không thể coi HTML là nội dung tĩnh hoặc sandbox là cơ chế chặn mạng. CORS và các hạn chế của trình duyệt vẫn áp dụng. Frame HTML không có timeout.

Iframe/object/embed/base bị loại bỏ khi dựng HTML; frame-src/object-src/form-action bị chặn. Không truyền access token của parent. Frame HTML có `window.fine.readTag/subscribe/writeTag` cho các tag khai báo trong `config.htmlTagRefs` (`data-tag`, tối đa 200); ghi chỉ đi qua parent ở runtime và server vẫn kiểm quyền ghi.

Đây là mô tả implementation hiện tại, khác với validator template/CSS của hmi-core ở backend.

## Lưu, đổi tên và xóa

Asset tham chiếu bằng ID nên đổi tên không làm mất link. Update dùng revision và kiểm tra usage; stale revision bị từ chối. Xóa bị chặn nếu còn tham chiếu đã lưu (widget, event handler màn hình và dự án). SCRIPT được kiểm tra cú pháp khi lưu (`SCRIPT_SYNTAX_ERROR`). Tham chiếu chưa autosave có thể trở nên không hợp lệ; cần sửa link khi lưu bị lỗi hoặc widget báo missing asset.

HTML inline giới hạn 100.000 ký tự, tên file 150 ký tự. Code asset là tài nguyên project. Export JSON màn hình không thay thế project package; dùng [export/import release](../../docs/releases-runtime.md) để chuyển cả dự án và xem cảnh báo ID trong code.

API `/api/projects/:projectId/code`: GET cần VIEW; POST, PATCH `/:id`, DELETE `/:id` cần EDIT. PATCH kèm revision; kind không đổi. Schema được cài qua toàn bộ chuỗi Prisma migration, không cần chạy riêng seed để bật code assets.
