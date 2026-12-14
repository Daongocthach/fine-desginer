Bài này giải thích hai cách xem màn hình hoạt động ngay khi đang thiết kế: **Mô phỏng** (ngay trên canvas) và **Xem trước** (mở màn hình trong tab riêng), và khác biệt của chúng so với Runtime.

## So sánh nhanh

| | Mô phỏng | Xem trước | Runtime |
|---|---|---|---|
| Ở đâu | Ngay trên canvas thiết kế (và trong trình chỉnh 3D) | Tab trình duyệt mới | Địa chỉ Runtime của dự án |
| Nội dung | Thiết kế đang mở | **Bản thiết kế đã lưu** của một màn hình | Phiên bản đã xuất bản mới nhất của cả dự án |
| Dữ liệu tag | Giá trị trực tiếp của các tag đang gắn trên màn hình | Giá trị trực tiếp | Giá trị trực tiếp |
| Điều kiện | Dự án phải **đã dừng** | Dự án phải **đã dừng** để đọc dữ liệu trực tiếp | Dự án **đang chạy** |
| Hành động (nút, script) | Không chạy | Chạy | Chạy |

> [!NOTE]
> Trình thiết kế (kể cả **Mô phỏng** và **Xem trước**) không dùng chung kết nối PLC với Runtime. Khi dự án đang chạy, dữ liệu trực tiếp dành cho Runtime; muốn xem dữ liệu trong Designer, hãy dừng dự án trước.

## Bật Mô phỏng trên canvas

1. Mở menu **Tuỳ chọn & Công cụ** ở góc phải thanh trên cùng của Designer.
2. Chọn **Bật dữ liệu mô phỏng**. Khi đã bật, mục đổi thành **Tắt dữ liệu mô phỏng** và có chấm trạng thái: xanh là đang kết nối, nhấp nháy là đang tải, đỏ là lỗi.
3. Các widget gắn tag trên màn hình đang mở bắt đầu hiện giá trị trực tiếp: số đổi, màu và hiệu ứng động chạy, bảng giám sát tag cập nhật, chi tiết 3D chuyển động.

Trong **trình chỉnh 3D** có nút **Mô phỏng** riêng ở thanh trên cùng, bật/tắt cùng trạng thái này.

Nếu dự án đang chạy, Designer không bật được mô phỏng và báo **Cần dừng dự án trước khi trình mô phỏng kết nối OPC UA.** Dừng dự án bằng **Menu dự án** → **Dừng dự án**.

> [!WARNING]
> **Mô phỏng** đọc giá trị thật từ các kết nối của dự án (PLC, OPC UA, Modbus…). Nó chỉ dùng để xem, không ghi gì xuống thiết bị. Khi bạn bấm **Khởi động dự án**, chế độ mô phỏng bị tắt.

### Ép giá trị để thử

Muốn xem widget phản ứng thế nào với một giá trị bất kỳ (ví dụ nhiệt độ vượt ngưỡng) mà không cần thiết bị:

1. Bật **Mô phỏng**.
2. Chọn widget, trong danh sách **Liên kết biến** bấm biểu tượng tia chớp **Ép giá trị (mô phỏng)** cạnh biến.
3. Nhập **Giá trị ép** rồi bấm **Áp dụng**. Bấm **Xoá giá trị ép** để quay về giá trị thật.

Giá trị ép **chỉ áp dụng trong trình thiết kế, không ghi xuống PLC**. Xem thêm [Biến nội bộ, xem và ép giá trị tag](guide:variables-tags).

## Xem trước màn hình

1. Mở menu **Tuỳ chọn & Công cụ** và chọn **Xem trước** (cần đang mở một màn hình).
2. Designer lưu thay đổi hiện tại, rồi mở màn hình trong tab mới, toàn khung và không có thanh công cụ, gần giống Runtime.

Trong **Xem trước**:

- Dữ liệu trực tiếp được đọc theo cùng quy tắc như Designer (dự án phải đã dừng).
- Hành động của nút, widget và sự kiện **chạy thật**: chuyển màn hình, mở popup, chạy script, **Ghi tag**…
- Nút **Console** ở góc hiện log và lỗi của script (`ctx.log`).
- Chuyển ngôn ngữ để kiểm tra bản dịch bằng widget **Chọn ngôn ngữ** (widget này chỉ chọn được khi bật **Mô phỏng** hoặc **Xem trước**). Xem [Đa ngôn ngữ cho dự án](guide:project-languages).

> [!WARNING]
> Lệnh ghi trong **Xem trước** đi thẳng xuống thiết bị, như ở Runtime. Hãy kiểm tra kỹ biến và giá trị trước khi bấm nút ghi. Muốn thử logic script mà không ghi gì, dùng **Chạy thử** trong trình soạn script (xem [Sự kiện và script](guide:events-scripts)).

Thêm `?demo=1` vào địa chỉ tab xem trước để bật dữ liệu mẫu; khi đó trang hiện chú thích **Đang hiển thị dữ liệu mẫu — không phải dữ liệu thực**.

## Mô phỏng trên Runtime

Trong **Cài đặt dự án** có mục **Mô phỏng trên runtime** với công tắc **Chạy mô phỏng trên runtime**:

- **Bật**: tag của kết nối Simulator tiếp tục thay đổi và băng tải 3D tự chạy trên Runtime.
- **Tắt** (mặc định): tag Simulator đứng yên ở giá trị ban đầu; băng tải chỉ chạy khi có tag tốc độ. Trong Designer luôn mô phỏng.

Cài đặt băng tải áp dụng từ lần xuất bản tiếp theo. Xem [Xuất bản và chạy Runtime](guide:publish-runtime).

## Sự cố thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| Bật **Mô phỏng** nhưng không có giá trị | Dự án đang chạy: dừng dự án trước. Hoặc tag chưa gắn vào widget; hoặc kết nối bị **Mất kết nối** (xem [Xử lý sự cố](guide:troubleshooting)) |
| Chấm đỏ cạnh **Mô phỏng** | Có lỗi khi đọc giá trị của kết nối hoặc tag; kiểm tra tab **Truyền thông** |
| **Xem trước** báo **Không thể tải bản xem trước.** | Thử tải lại tab; nếu vẫn lỗi, kiểm tra màn hình còn tồn tại và máy tính còn kết nối tới máy chủ FineDesign |
| Chuyển động 3D, hiệu ứng động không chạy trên canvas | Hiệu ứng chạy ở **Xem trước** và Runtime; trên canvas phải bật **Mô phỏng** |
