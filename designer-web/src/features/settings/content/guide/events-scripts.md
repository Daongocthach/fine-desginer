Bài này hướng dẫn làm cho màn hình "sống": gắn **sự kiện** (bấm nút, mở màn hình, giá trị tag đổi…) với **hành động** (mở màn hình, ghi tag, chạy script…), và viết **script** JavaScript khi cần logic phức tạp hơn.

## Sự kiện và hành động

Mỗi sự kiện chạy một **chuỗi hành động** theo thứ tự từ trên xuống. Bạn gắn chuỗi này ở thanh thuộc tính bên phải.

### Sự kiện của widget

1. Chọn widget, mở mục **Sự kiện** (với nút bấm là nhóm **Hành động**).
2. Bấm **Thêm sự kiện…** và chọn sự kiện cần dùng.
3. Bấm **Thêm hành động**, chọn loại hành động rồi điền các trường.
4. Kéo biểu tượng **Kéo để sắp xếp** hoặc dùng **Chuyển lên** / **Chuyển xuống** để đổi thứ tự; **Xoá hành động** để bỏ.

| Sự kiện | Khi nào chạy |
|---|---|
| **Khi nhấn** | Bấm vào widget |
| **Khi tải widget** | Widget xuất hiện trên màn hình |
| **Khi giá trị binding đổi** | Giá trị của các tag gắn vào widget thay đổi |
| **Khi người dùng nhập (HTML)** | Người dùng nhập trong widget HTML |
| **Nhấn** / **Nhả** | Nhấn xuống / thả chuột hoặc ngón tay |
| **Khi giữ (lặp lại)** | Lặp lại mỗi chu kỳ trong lúc giữ |
| **Khi nhấn phím** | Nhấn một phím trong khung widget (chọn **Phím**, ví dụ `Enter`, `Escape`, `F1`…) |
| **Khi bấm vào chi tiết 3D** | Chỉ cho [Mô hình 3D](guide:model-3d) |

### Sự kiện của màn hình

Bỏ chọn mọi widget (bấm vào vùng trống), thanh thuộc tính hiện **Sự kiện màn hình**:

| Sự kiện | Khi nào chạy |
|---|---|
| **Khi mở màn hình** / **Khi đóng màn hình** | Màn hình được mở / đóng |
| **Theo chu kỳ (timer)** | Lặp lại; **Chu kỳ (ms, tối thiểu 1000)** |
| **Mất kết nối** / **Có lại kết nối** | Dữ liệu trực tiếp bị cũ / hồi phục |
| **Báo động xuất hiện** / **Báo động hết** | Một báo động bật / tắt (xem [Cảnh báo](guide:alarms)) |

Sự kiện được lưu cùng thiết kế; khi rời màn hình sẽ báo **Đã tự lưu sự kiện của màn hình**.

### Các loại hành động

| Hành động | Công dụng |
|---|---|
| **Mở màn hình** | Chuyển sang màn hình khác (xem [Màn hình, master, popup và điều hướng](guide:screens-navigation)) |
| **Mở popup** / **Đóng popup** | Mở một màn hình loại Popup, hoặc đóng popup hiện tại |
| **Ghi tag** | Ghi giá trị vào biến: **Đặt giá trị**, **Đảo trạng thái (bật/tắt)**, **Cộng thêm**, thao tác bit (xem [Nút bấm và điều khiển nhập liệu](guide:controls)) |
| **Chạy script** | Gọi một hàm trong script của dự án |
| **Thông báo** | Hiện thông báo; chọn **Kiểu thông báo** (**Thông tin**, **Thành công**, **Cảnh báo**, **Lỗi**) |
| **Đổi ngôn ngữ** | Đổi ngôn ngữ hiển thị của Runtime sang một ngôn ngữ của dự án |
| **Xác nhận báo động** | Xác nhận mọi báo động chưa xác nhận |

### Tuỳ chọn của sự kiện

Bấm **Tùy chọn** ở sự kiện để chỉnh:

- **Khi giá trị binding đổi**: **Chỉ theo dõi các tag** (để trống: chạy khi bất kỳ giá trị binding nào đổi) và **Chờ ổn định (ms)** để gộp nhiều thay đổi liên tiếp.
- **Khi giữ (lặp lại)**: **Lặp lại mỗi (ms, 100–10000)**.
- **Hỏi xác nhận**: hỏi một lần trước khi chạy cả chuỗi, có thể đặt **Tiêu đề**, **Nội dung**, **Nút xác nhận**, **Nút huỷ**.

> [!NOTE]
> Hành động chỉ chạy ở **Xem trước** và Runtime, không chạy trên canvas thiết kế. Xem [Giả lập và xem trước](guide:simulator-preview).

## Viết script

Script nằm trong tab **Mã** (**Quản lý mã**) ở thanh bên trái.

1. Bấm **Thêm script**. Trình soạn code toàn màn hình mở ra (**Tạo code · …**).
2. Nhập **Tên file**, ví dụ `bom1/khoi_dong.js`. Dùng dấu `/` trong tên để tạo thư mục.
3. Viết code. Mỗi hàm bạn `export` là một "điểm vào" có thể gắn vào hành động. Lưu bằng **Ctrl+S** (nút **Lưu code**).
4. Quay lại sự kiện cần dùng, thêm hành động **Chạy script**, chọn **File script** và **Hàm**.

Mẫu có sẵn khi tạo script mới:

```js
export async function main(ctx) {
  const eventType = ctx.event?.type || "unknown"
  ctx.setText("Đã kích hoạt sự kiện: " + eventType)
  ctx.log("Đã chạy", ctx.values)
  // await ctx.writeTag("<tag-id>", true)
  // await ctx.setVar("lastEvent", eventType)
  // ctx.widget("Pump 1").set({ background: "#16a34a" })
}
```

Trong hành động **Chạy script** còn có:

- **Tham số (ctx.args)**: cặp tên/giá trị truyền vào hàm, đọc bằng `ctx.args.tên`.
- **Tag đọc**: các tag script đọc bằng `ctx.readTag(id)`.
- **Tag ghi**: các tag script được phép ghi bằng `ctx.writeTag`. Script không ghi được tag nào ngoài danh sách này.
- Bấm vào tag để sao chép `id` dùng trong script.

### API của `ctx`

| Hàm / thuộc tính | Ý nghĩa |
|---|---|
| `ctx.values` | Giá trị binding của widget |
| `ctx.args`, `ctx.event` | Tham số của hành động; thông tin sự kiện |
| `ctx.readTag(id)` | Giá trị hiện tại của tag (chỉ tag khai báo ở **Tag đọc**) |
| `await ctx.writeTag(id, giá_trị)` | Ghi tag (chỉ tag khai báo ở **Tag ghi**) |
| `await ctx.getVar(tên)` / `ctx.setVar(tên, giá_trị)` | Đọc / ghi biến nội bộ của dự án |
| `await ctx.api(tên, vars?)` | Gọi một HTTP API đã lưu trong dự án |
| `await ctx.fetch(url, options?)` | Gọi HTTP (trả về `ok`, `status`, `text()`, `json()`) |
| `ctx.navigate(screenId)`, `ctx.openPopup(id)`, `ctx.closePopup()` | Điều hướng |
| `ctx.setText(chữ)`, `ctx.log(...)` | Đổi chữ của widget đang gọi; ghi log vào **Console** |
| `ctx.widget("Tên")` | Điều khiển widget theo tên hoặc id: `.show()`, `.hide()`, `.enable()`, `.disable()`, `.setText(chữ)`, `.set({ background: "#e11", blink: true })`, `.reset()`, `await .value()` |
| `ctx.onTagChange(id, fn)`, `ctx.every(ms, fn)`, `ctx.after(ms, fn)`, `ctx.onClose(fn)` | Giữ script chạy liên tục; mỗi hàm trả về hàm huỷ |

Giá trị script đặt cho widget (qua `.set`) thắng binding cho tới khi gọi `.reset()` hoặc đóng màn hình. `ctx.every` tối thiểu 100 ms. Script gắn ở **Khi mở màn hình** chạy liên tục tới khi đóng màn hình; gắn ở **Khi tải widget** thì tới khi widget biến mất.

Ví dụ: bấm nút để bật bơm nếu mức bồn đủ.

```js
export async function batBom(ctx) {
  const muc = ctx.readTag("<id-tag-muc-bon>")
  if (muc < 20) {
    ctx.log("Mức bồn thấp, không bật bơm")
    return
  }
  await ctx.writeTag("<id-tag-bom>", true)
}
```

Hãy khai báo `<id-tag-muc-bon>` ở **Tag đọc** và `<id-tag-bom>` ở **Tag ghi** của hành động.

### Chạy thử và gỡ lỗi

- Nút **Chạy thử** mở **Chạy thử script**: chọn **Hàm**, nhập **Sự kiện giả lập**, `values` và `args` (JSON). Ở chế độ này `writeTag`, `setVar`, `navigate` không ghi gì mà chỉ ghi lệnh vào console; `fetch` vẫn chạy thật.
- Nút **Console** hiện log của `ctx.log` và lỗi, có thể **Lọc theo file** và **Xoá console**.
- Lỗi cú pháp hiện **Lỗi dòng …** cạnh file. Script chạy quá lâu báo **Script chạy quá … giây**.
- Khi sửa hoặc xoá file đang được dùng, hệ thống cảnh báo (**File đang được sử dụng**, **Hàm đang được sử dụng**); bạn có thể **Vẫn lưu** hoặc **Vẫn xoá**.

## Script chạy khi dự án khởi động

Trong tab **Mã**, thẻ **Chạy khi dự án khởi động** cho chọn một **File script** và **Hàm** để máy chủ chạy một lần mỗi khi dự án khởi động, kể cả khi không ai mở Runtime. Chọn **Không chạy** để tắt. Bản chạy phía máy chủ chỉ có `ctx.readTag`, `ctx.writeTag`, `ctx.getVar`, `ctx.setVar` và `ctx.log`; khi dự án đang chạy, nút **Chạy lại** cho chạy tay và **Nhật ký** hiện kết quả. Mỗi lần chạy giới hạn thời gian 60 giây.

## Lưu ý

- Script chạy trong một khung cô lập, không truy cập trang chính hay máy chủ.
- Muốn dùng JavaScript trong HTML của widget, xem [Ảnh, video và HTML](guide:media).
- Lệnh ghi đi thẳng xuống thiết bị; hãy thử bằng **Chạy thử** trước.
