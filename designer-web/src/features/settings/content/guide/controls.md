Bài này hướng dẫn dùng các widget điều khiển và nhập liệu: nút bấm, công tắc, ô nhập, hộp lựa chọn, thanh tiến trình… và cách để chúng ghi giá trị xuống tag (biến) một cách an toàn.

## Các widget có sẵn

Trong tab **Tiện ích** (thư viện widget), nhóm **Điều khiển** và **Hiển thị** có:

| Widget | Dùng để |
|---|---|
| **Nút bấm** (`BUTTON`) | Bấm để chạy hành động (mở màn hình, ghi tag, chạy script…) hoặc giữ nút để ghi giá trị |
| **Nút nhấn nhả** (`PUSH_BUTTON`) | Giống **Nút bấm**, mặc định chữ **Khởi động** |
| **Nút bật / tắt** (`TOGGLE_BUTTON`) | Mỗi lần bấm đảo trạng thái; hiện chữ khác nhau khi bật và khi tắt |
| **Nút tăng giảm** (`ROCKER_BUTTON`) | Hai nút **-** / **+** tăng giảm giá trị theo một bước |
| **Công tắc** (`SWITCH`) | Gạt bật / tắt |
| **Ô đánh dấu** (`CHECKBOX`), **Nút radio** (`RADIO`) | Chọn đúng/sai |
| **Ô nhập liệu** (`INPUT`) | Nhập văn bản hoặc số. Cùng widget này còn có **Ô nhập nhiều dòng**, **Chọn ngày**, **Thanh tìm kiếm** |
| **Hộp lựa chọn** (`SELECT`) | Chọn một mục trong danh sách |
| **Ngày & Giờ** (`DATETIME`) | Hiển thị giờ hệ thống hoặc một thời điểm tuỳ chỉnh (chỉ để xem) |
| **Thanh tiến trình** (`PROGRESS_BAR`) | Hiển thị giá trị dạng thanh (chỉ để xem) |

Kéo widget vào canvas rồi chọn nó; thuộc tính hiện ở thanh bên phải. Cách thêm và sắp xếp xem [Thêm và sắp xếp widget](guide:widgets-basics).

## Cấu hình từng loại

### Nút bấm và nút nhấn nhả

Trong nhóm **Nội dung**: **Văn bản**, **Biểu tượng** và **Vị trí icon** (trái/phải). Mục **Biến thể** chọn **Chính (Primary)** hoặc **Phụ (Secondary)**. Có thể chỉnh **Nền khi rê**, **Nền khi nhấn**, **Nền khi tắt**, và bật **Vô hiệu hóa**.

Nhóm **Hành động** có ô **Hành vi**:

| Hành vi | Ý nghĩa |
|---|---|
| **Nhấn nhả (Click)** | Mỗi lần bấm chạy chuỗi hành động của sự kiện **Khi nhấn** |
| **Giữ nút (Momentary)** | (không có xác nhận) Ghi **Giá trị khi nhấn** khi bắt đầu giữ và **Giá trị khi nhả** khi thả tay (mặc định `true` / `false`), vào tag đã gắn |

Ngoài ra nút có thể **Làm nổi khi màn hình đích đang mở** (hữu ích cho thanh điều hướng) và hiện **Huy hiệu**.

### Nút bật / tắt và nút tăng giảm

- **Nút bật / tắt**: đặt **Chữ khi bật** và **Chữ khi tắt**. Chưa có chữ thì hiện **Bật** / **Tắt**.
- **Nút tăng giảm**: chỉnh **Bước** (mặc định 1); đơn vị hiển thị cạnh giá trị. Giá trị bị kẹp trong khoảng cho phép; chạm giới hạn thì nút không ghi nữa.

### Công tắc

- **Nhãn**, **Bật mặc định**.
- Nhóm **Trạng thái**: màu và nhãn riêng cho **Bật** và **Tắt**; ngoài ra có **Kích cỡ** (S/M/L) và **Màu nút gạt**.

### Ô đánh dấu và nút radio

**Nhãn**, **Hướng** (**Ngang** / **Dọc**), **Khoảng cách**, **Đã chọn**, **Kích cỡ** và các màu (**Màu chọn**, **Màu chưa chọn**, **Màu dấu tích**).

### Ô nhập liệu và hộp lựa chọn

Ô nhập có mục **Kiểu nhập**:

| Kiểu | Ghi chú |
|---|---|
| **Văn bản**, **Mật khẩu**, **Tìm kiếm** | Kiểu **Tìm kiếm** có nút xoá và ghi văn bản ngay khi đang gõ (ví dụ để lọc bảng) |
| **Số** | Có **Số lẻ**, **Đơn vị**, **Tối thiểu (Min)**, **Tối đa (Max)**, **Bước** và **Bàn phím số trên màn hình** (**Tự động (màn hình cảm ứng)**, **Luôn dùng**, **Không dùng**) |
| **Văn bản nhiều dòng** | Chọn **Số dòng**; Enter xuống dòng, giá trị được ghi khi rời ô |
| **Ngày**, **Tháng**, **Giờ**, **Ngày và giờ** | Ngày được ghi dạng `YYYY-MM-DD`; có thể giới hạn **Sớm nhất được chọn** / **Muộn nhất được chọn** |

**Hộp lựa chọn** quản lý danh sách ở nhóm **Tùy chọn**: mỗi dòng có **Nhãn** (chữ hiện ra) và **Giá trị** (giá trị ghi xuống tag); bấm **Thêm tùy chọn** để thêm dòng.

### Thanh tiến trình và Ngày & Giờ

- **Thanh tiến trình**: nhóm **Dữ liệu** gắn tag vào **Giá trị** (hoặc dùng **Giá trị tĩnh**); nhóm **Phạm vi** có **Min** / **Max**; nhóm **Hiển thị** có **Hiện giá trị**, **Số lẻ**, **Đơn vị**, **Hướng**, **Màu tiến trình**, **Màu rãnh**.
- **Ngày & Giờ**: **Nguồn thời gian** là **Thời gian thực (Hệ thống)** hoặc **Thời gian tùy chỉnh**; **Định dạng hiển thị** chọn sẵn hoặc **Mẫu định dạng** tuỳ ý.

## Ghi giá trị xuống tag

Có hai cách để một widget ghi giá trị.

### Cách 1: gắn tag vào chính widget

Dùng cho công tắc, ô đánh dấu, radio, hộp lựa chọn, ô nhập, nút bật/tắt, nút tăng giảm, và nút ở chế độ **Giữ nút (Momentary)**.

1. Chọn widget, trong nhóm **Dữ liệu** bấm vào ô **Giá trị** (hiện `{ + }`) rồi chọn biến.
2. Bấm vào tên biến vừa gắn, mở mục **Chế độ** và chọn **Ghi** (chỉ ghi xuống tag) hoặc **2 chiều** (vừa hiển thị giá trị hiện tại vừa ghi). **Đọc** chỉ để hiển thị.
3. Mở **Xem trước** hoặc Runtime và thao tác để thử.

> [!NOTE]
> Nếu tag ở chế độ chỉ đọc, giao diện báo **Tag này ở chế độ chỉ đọc (Read-only)** và không cho ghi. Với tag Modbus, bật **Cho phép ghi từ widget** (xem [Kết nối Modbus](guide:modbus-tcp)).

### Cách 2: hành động **Ghi giá trị vào biến**

Dùng cho nút kiểu **Nhấn nhả (Click)**. Trong nhóm **Hành động**, bấm **Thêm hành động**, chọn **Ghi tag**, rồi điền:

| Trường | Ý nghĩa |
|---|---|
| **Biến cần ghi** | Chỉ liệt kê biến cho phép ghi (quyền `WRITE` hoặc `READ_WRITE`) |
| **Cách ghi** | **Đặt giá trị**, **Đảo trạng thái (bật/tắt)**, **Cộng thêm**, hoặc thao tác bit (**Bật bit**, **Tắt bit**, **Đảo bit**, số thứ tự bit 0–31) |
| **Giá trị** / **Bước cộng** | Giá trị cần ghi, hoặc lượng cộng thêm; có thể đặt **Giá trị nhỏ nhất** / **Giá trị lớn nhất** để kẹp |

Chi tiết về chuỗi hành động xem [Sự kiện và script](guide:events-scripts).

## Hỏi xác nhận trước khi ghi

Lệnh ghi đi thẳng xuống PLC, nên với thao tác nguy hiểm hãy bắt buộc xác nhận:

- Với công tắc, ô đánh dấu, radio, ô nhập, hộp lựa chọn và nút **Nhấn nhả (Click)**: trong nhóm **Nâng cao** của widget, bật **Yêu cầu xác nhận** và (tuỳ chọn) nhập **Nội dung xác nhận**. Nút bật/tắt và nút tăng giảm cũng có công tắc **Yêu cầu xác nhận** trong thuộc tính. Nếu để trống, hộp thoại hiện **Xác nhận ghi giá trị** với nội dung mặc định **Ghi giá trị … cho …?**; bấm **Ghi** để đồng ý hoặc **Huỷ**.
- Với chuỗi hành động của một sự kiện, bật **Hỏi xác nhận** ở phần **Tùy chọn** của sự kiện. Có thể đặt **Tiêu đề**, **Nội dung**, **Nút xác nhận**, **Nút huỷ**. Xác nhận được hỏi một lần cho cả chuỗi; **Huỷ** bỏ qua mọi hành động.

> [!WARNING]
> Xác nhận chỉ áp dụng ở **Xem trước** và Runtime, không áp dụng trên canvas thiết kế. Hành động ghi cũng chỉ chạy ở hai chế độ đó.

## Lưu ý

- Ô nhập số báo **Giá trị phải trong khoảng … .. …** nếu nhập ngoài **Min** / **Max**, và **Số không hợp lệ** nếu không phải số.
- Khi đang ghi, widget hiện **Đang ghi…**; ghi lỗi sẽ báo **Không ghi được giá trị**.
- Runtime không có đăng nhập, nên ai mở được địa chỉ Runtime đều bấm được các nút này. Xem [Xuất bản và chạy Runtime](guide:publish-runtime).
- Muốn thử mà không ghi xuống thiết bị thật, xem [Giả lập và xem trước](guide:simulator-preview).
