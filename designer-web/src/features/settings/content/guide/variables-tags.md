Bài này hướng dẫn quản lý danh sách biến của dự án (biến nội bộ và tag từ kết nối), xem giá trị thật theo thời gian thực ngay trong trình thiết kế, và ép giá trị khi chạy giả lập.

## Biến nội bộ

Biến nội bộ không gắn với thiết bị: giá trị do dự án giữ, dùng để lưu trạng thái, kết quả tính toán hoặc dữ liệu script ghi vào.

### Tạo biến nội bộ

1. Trong Designer, chọn tab **Quản lý biến** ở thanh bên trái.
2. Bấm dấu **+** (**Tạo biến nội bộ**).
3. Điền hộp thoại **Tạo biến nội bộ** rồi bấm **Tạo biến**.

| Tham số | Ý nghĩa |
|---|---|
| **Tên biến** | Bắt đầu bằng chữ hoặc `_`, gồm chữ, số, `_` hoặc dấu chấm; tối đa 150 ký tự; không phân biệt hoa thường |
| **Kiểu dữ liệu** | **Số**, **Chuỗi**, **Đúng/Sai** hoặc **JSON**. Đổi kiểu sẽ đặt lại giá trị về `null` |
| **Phạm vi** | **Dự án (dùng chung)**: máy chủ giữ giá trị, mọi màn hình và thiết bị thấy cùng một giá trị. **Phiên (riêng từng tab đang chạy)**: giá trị chỉ nằm trong màn hình hoặc tab xem trước đang chạy, không gửi lên máy chủ. Đổi phạm vi cũng đặt lại về `null` |

Giá trị mặc định luôn là `null`. Biến được ghi từ script của widget HTML:

```js
await ctx.setVar("ten_bien", 25)
```

Giá trị phải khớp kiểu của biến; `null` để xóa. Giá trị biến dự án được máy chủ lưu và đồng bộ cho mọi màn hình. Xem [Sự kiện và script](guide:events-scripts).

## Danh sách biến

Tab **Quản lý biến** gom biến thành nhóm: **Biến nội bộ** và một nhóm cho mỗi kết nối (**Kết nối <tên>**). Dùng ô tìm kiếm (theo tên, kiểu biến hoặc kết nối) và các bộ lọc **Tất cả**, **Biến nội bộ**, **Kết nối**. Nút làm mới là **Làm mới biến và kết nối**. Biến đang dùng trên màn hình đang mở được đánh dấu (**Đang sử dụng trên màn hình**).

Mở menu **...** (hoặc chuột phải) của một biến:

| Mục | Tác dụng |
|---|---|
| **Cài đặt cảnh báo** | Mở thiết lập cảnh báo cho biến (xem [Cảnh báo](guide:alarms)) |
| **Xem nơi sử dụng** | Chỉ ra các widget đang dùng biến |
| **Đổi biến** | Thay biến này bằng biến khác ở mọi nơi dùng |
| **Sửa thông tin** | Sửa tên, kiểu, v.v. (cần quyền chỉnh sửa) |
| **Xóa biến** | Xóa biến; hộp thoại cho biết số liên kết widget sẽ bị gỡ và các tham chiếu khác sẽ hỏng |

Bấm **Đổi tên** để đổi tên; liên kết widget tới biến được giữ nguyên.

## Xem giá trị thật

### Tooltip của biến

Rê chuột lên một biến trong danh sách để thấy tên, kiểu, quyền truy cập (`READ`/`READ_WRITE`), đơn vị, **Nguồn**, **Địa chỉ**, **External ID** và **Giá trị** hiện tại. Cạnh giá trị có nhãn chất lượng (ví dụ `GOOD`) và nút **Sao chép giá trị**. Khi chưa có giá trị, tooltip ghi "chưa đọc được (designer chỉ đọc khi project đang dừng)".

### Bảng Theo dõi biến

Ở cuối thanh bên (hiện trên các tab **Tiện ích**, **Màn hình**, **Truyền thông**, **Quản lý biến**) có bảng **Theo dõi biến**:

1. Bấm **Chọn biến theo dõi** và chọn các biến cần xem. Dòng trống ghi **Chọn biến để xem giá trị realtime tại đây.**
2. Mỗi dòng hiện tên và giá trị (kèm đơn vị) cập nhật khoảng 2 giây một lần. Chấm xanh là giá trị tốt; chấm xám và dấu `—` là chưa có giá trị hoặc chất lượng xấu. Rê chuột vào giá trị để xem chất lượng.
3. Bấm **Đổi** để thay biến, hoặc nút bỏ (**Bỏ theo dõi ...**) để xóa khỏi bảng.
4. Dùng **Thu gọn theo dõi biến** / **Mở rộng theo dõi biến** để ẩn hoặc hiện bảng.

Giá trị chỉ có khi kết nối đang chạy và đọc được. Nếu thấy `—`, kiểm tra [Tổng quan kết nối và tag](guide:connections-overview).

## Ép giá trị (mô phỏng)

Khi thiết kế, bạn có thể ép một biến nhận giá trị tùy ý để xem widget phản ứng, mà không cần thiết bị.

> [!WARNING]
> **Ép giá trị** chỉ áp dụng trong trình thiết kế, **không ghi xuống PLC** hay thiết bị.

1. Bắt đầu giả lập (xem [Giả lập và xem trước](guide:simulator-preview)). Nút ép chỉ hiện khi giả lập đang chạy.
2. Chọn widget, trong bảng thuộc tính tìm thuộc tính đã gắn biến (không phải chế độ chỉ ghi).
3. Bấm biểu tượng tia sét (**Ép giá trị (mô phỏng)**) cạnh biến.
4. Nhập **Giá trị ép** rồi bấm **Áp dụng**. Biểu tượng chuyển màu vàng khi đang ép.
5. Bấm **Xoá giá trị ép** (hoặc áp dụng ô trống) để bỏ ép biến đó. Thanh trạng thái canvas có **Bỏ ép tất cả giá trị** khi nhiều biến đang bị ép.

## Sự cố thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| Không thấy nút ép giá trị | Giả lập chưa chạy, hoặc thuộc tính chưa gắn biến / chỉ ở chế độ ghi. |
| Giá trị biến hiện `—` hoặc "chưa đọc được" | Kết nối chưa chạy hoặc lỗi; xem **Chất lượng** trong tooltip và trạng thái kết nối. |
| **Tên chỉ gồm chữ, số, _ hoặc dấu chấm và không bắt đầu bằng số** | Sửa tên biến nội bộ theo quy tắc ở bảng trên. |
| Xóa biến báo tham chiếu hỏng | Biến còn được dùng trong công thức, script hoặc sự kiện; dùng **Xem nơi sử dụng** để sửa trước khi xóa. |
| Ghi từ script không đổi giá trị ở màn hình khác | Biến đang ở phạm vi **Phiên**; đổi sang **Dự án (dùng chung)** nếu cần chia sẻ. |
