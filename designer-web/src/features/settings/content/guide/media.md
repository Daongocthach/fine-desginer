Bài này hướng dẫn dùng ba widget hiển thị nội dung bên ngoài: **Hình ảnh**, **Video** và **HTML** (kèm **Trang web**) để chèn logo, sơ đồ, camera giám sát hoặc một trang web vào màn hình.

## Hình ảnh

Kéo **Hình ảnh** (nhóm **Cơ bản**) vào canvas, chọn widget rồi vào nhóm **Hình ảnh**:

1. Bấm **Tải ảnh từ máy** để chọn ảnh, hoặc nhập địa chỉ ảnh vào ô **URL**.
2. Chọn **Kiểu hiển thị ảnh**: **Kéo giãn**, **Vừa**, **Phủ** hoặc **Gốc**.
3. (Tuỳ chọn) bật **Phóng to ảnh khi nhấn**. Khi bật có thêm **Nền popup ảnh** (**Theo màn hình**, **Sáng**, **Tối**) và **Hiện icon phóng to** với loại, màu, kích thước icon.

Ảnh tải lên chấp nhận JPEG, PNG hoặc WebP, tối đa 5 MB. Ảnh được lưu trên máy chủ và ai có đường dẫn đều xem được, nên đừng tải ảnh chứa thông tin nhạy cảm.

### Ảnh theo trạng thái

Muốn ảnh đổi theo dữ liệu (ví dụ van mở/đóng), dùng nhóm **Ảnh theo trạng thái**:

1. Ở nhóm **Ảnh theo trạng thái**, gắn **Biến (Tag)** cho widget (hoặc nhập **Giá trị** tĩnh để thử).
2. Bấm **Thêm trạng thái**; mỗi dòng gồm **Giá trị** của tag, **URL ảnh** và **Mô tả ảnh (alt)**.
3. Khi giá trị tag khớp một trạng thái, widget hiện ảnh của trạng thái đó.

Trong nhóm **Nâng cao** còn có **Ảnh có sẵn** (chọn nhanh ảnh dựng sẵn) và **Ảnh động**: gắn tag trả về đường dẫn ảnh vào thuộc tính này để đổi ảnh theo dữ liệu.

Xem cách gắn tag ở [Gắn dữ liệu cho widget](guide:data-binding).

## Video

Kéo **Video** vào canvas rồi vào nhóm **Video**:

1. Bấm **Tải video lên từ máy**, hoặc nhập địa chỉ video vào ô **URL**.
2. Chọn **Kiểu hiển thị ảnh** (cách lấp khung) và các tuỳ chọn ở mục **Phát**.

| Tuỳ chọn | Ý nghĩa |
|---|---|
| **Tự phát** | Video tự chạy khi màn hình mở |
| **Lặp lại** | Chạy lại từ đầu khi hết |
| **Tắt tiếng** | Cần bật để trình duyệt cho phép tự phát |
| **Hiện nút điều khiển** | Hiện thanh play/pause cho người xem |
| **Ảnh chờ (poster)** | Ảnh hiện trước khi video chạy |

Mặc định video **Tự phát**, **Lặp lại** và **Tắt tiếng**. Có thể gắn tag vào **Nguồn video động** để đổi video theo dữ liệu.

> [!NOTE]
> Hỗ trợ MP4 và WebM, tối đa 50 MB. Nguồn video phải là URL `http(s)` hoặc đường dẫn `/uploads/…`; nếu không sẽ báo **Nguồn video phải là URL http(s) hoặc đường dẫn /uploads/….** Trình duyệt thường chặn tự phát khi video có tiếng. Trên canvas thiết kế chỉ hiện khung hình đầu; video chạy ở **Xem trước** và Runtime.

## HTML và Trang web

Widget **HTML** có hai nguồn, chọn ở ô **Nguồn**:

| Nguồn | Dùng khi |
|---|---|
| **Mẫu HTML** | Bạn tự viết HTML/CSS/JavaScript để vẽ giao diện riêng |
| **Trang web (URL)** | Nhúng một trang web bên ngoài vào khung |

Thư viện có sẵn hai mục: **HTML** và **Trang web** (cùng loại widget, **Trang web** đặt sẵn nguồn URL).

### Trang web (URL)

1. Kéo **Trang web** vào canvas.
2. Nhập **Địa chỉ web (URL)**, dạng `https://…`. Chỉ nhận địa chỉ `http` và `https`; địa chỉ khác báo **Chỉ hiển thị được địa chỉ http và https.**
3. Tuỳ chọn: **Cho phép script trong trang** (bật mặc định) và **Hiện nút toàn màn hình**.

Chỉ các trang cho phép nhúng mới hiển thị được. Có thể gắn tag vào thuộc tính `url` để đổi địa chỉ theo dữ liệu.

### Mẫu HTML

1. Kéo **HTML** vào canvas, chọn **Mẫu HTML** ở **Nguồn**.
2. Trong mục **HTML & Script**, bấm **Viết code HTML** để mở trình soạn code (khi đã có code, nút mở lại có chú thích **Mở trình soạn code HTML của widget**; muốn bỏ code bấm **Xóa code HTML**).
3. Viết HTML. Mục **Tag dùng trong code HTML** liệt kê các tag mà code gọi, kèm nhãn **Đọc** hoặc **Ghi**.

Trong HTML, bạn lấy dữ liệu theo hai cách:

- Thuộc tính `data-tag="Tên tag"` trên một phần tử: nội dung phần tử tự cập nhật theo tag.
- Đối tượng `fine` trong JavaScript của widget.

```html
<style>
  .card { padding: 12px; border-radius: 8px; background: #0f172a; color: #e2e8f0; }
  .val { font-size: 28px; font-weight: 700; }
</style>
<div class="card">
  <div>Nhiệt độ lò</div>
  <div class="val" data-tag="Nhiet_do_lo">--</div>
</div>
<button id="start">Khởi động</button>
<script>
  fine.subscribe('Nhiet_do_lo', (v) => console.log('Nhiệt độ:', v.Nhiet_do_lo))
  document.getElementById('start').onclick = () => fine.writeTag('Lenh_chay', true)
</script>
```

API của `fine`:

| Hàm | Công dụng |
|---|---|
| `fine.readTag("Tên tag")` | Giá trị hiện tại của tag |
| `fine.subscribe(tên hoặc [tên…], callback)` | Gọi callback mỗi khi tag đổi; trả về hàm huỷ đăng ký |
| `fine.writeTag("Tên tag", giá trị)` | Ghi tag; trả về `Promise` |
| `fine.api("tên", vars)` | Gọi một HTTP API đã lưu trong dự án |
| `fine.locale`, `fine.onLocale(cb)` | Ngôn ngữ hiện tại của Runtime |

Phần tử có `data-value="tên_binding"` được điền từ giá trị binding của widget.

> [!WARNING]
> Nếu tên tag được ghép lúc chạy (ví dụ `"Tag" + i`), tag đó không được liệt kê và không đọc được; hãy viết tên tag đầy đủ trong code. Nếu danh sách tag lệch so với code, bấm **Cập nhật** ở mục **Tag dùng trong code HTML**. Tag bị báo **Không tìm thấy tag** hoặc **Nhiều tag trùng tên** thì đổi tên cho khớp.

Nút **Mở Quản lý code** mở trình quản lý script của dự án; xem [Sự kiện và script](guide:events-scripts).

## Lưu ý

- Widget HTML chạy trong khung cô lập (sandbox) nên không truy cập được trang chính.
- Dữ liệu và lệnh ghi tag của HTML chạy ở **Xem trước** và Runtime; xem [Giả lập và xem trước](guide:simulator-preview).
- Chưa có code HTML thì widget hiện lời nhắc: **Thêm code trong Thuộc tính → HTML & Script → Code HTML.**
