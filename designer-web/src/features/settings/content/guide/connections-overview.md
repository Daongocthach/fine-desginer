Bài này giải thích **kết nối** và **tag (biến)** trong FineDesign, nơi quản lý chúng, các giao thức được hỗ trợ và cách biết một kết nối đang hoạt động hay không.

## Kết nối và tag là gì

- **Kết nối** (hay nguồn dữ liệu) là đường FineDesign nói chuyện với một thiết bị hoặc hệ thống bên ngoài: PLC, OPC UA server, MQTT broker, cơ sở dữ liệu, dịch vụ HTTP.
- **Tag** (trong giao diện gọi là **biến**) là một giá trị cụ thể trên kết nối đó, ví dụ thanh ghi `HR 100` của PLC hay topic `nhamay/lo1/nhietdo` của broker. Widget được gắn với tag để hiển thị hoặc ghi giá trị (xem [Gắn dữ liệu cho widget](guide:data-binding)).
- **Biến nội bộ** không thuộc thiết bị nào: giá trị do chính dự án giữ (xem [Biến nội bộ, xem và ép giá trị tag](guide:variables-tags)).

> [!NOTE]
> Kết nối thuộc riêng từng dự án. Dự án khác không xem hoặc dùng được kết nối của bạn. Tên kết nối và endpoint không được trùng trong cùng một dự án.

## Quản lý kết nối ở đâu

Trong trình thiết kế, mở dự án rồi chọn tab **Truyền thông** ở thanh bên trái. Các trang `/connections` và `/projects/<id>/data-sources` cũ đã chuyển hướng về danh sách dự án, nên mọi thao tác kết nối đều làm trong tab này.

1. Mở dự án trong Designer, chọn tab **Truyền thông**.
2. Bấm dấu **+** (**Thêm kết nối**) ở đầu tab và chọn giao thức.
3. Điền thông tin kết nối rồi bấm **Tạo kết nối**.

Kết nối được nhóm theo giao thức (OPC UA, Modbus, TCP/IP, MQTT). Mỗi dòng có chấm trạng thái, tên, endpoint và số biến của dự án trên kết nối đó. Bấm **...** ở mỗi dòng để **Kiểm tra kết nối** (Modbus), **Quản lý biến**, **Sửa kết nối** hoặc **Xóa kết nối**. Ô tìm kiếm lọc theo tên giao thức, tên kết nối hoặc endpoint.

Nếu bạn chỉ có quyền xem dự án, dấu **+** và menu **...** không hiện.

Cơ sở dữ liệu ngoài (SQL) nằm ở tab riêng **Database**, còn các request HTTP nằm ở tab **REST API**.

## Giao thức được hỗ trợ

| Nguồn | Thêm từ đâu | Cách lấy dữ liệu |
|---|---|---|
| OPC UA | **Truyền thông** → **+** → **OPC UA** | Duyệt cây node và tạo tag. Xem [Kết nối OPC UA](guide:opc-ua) |
| Modbus (TCP, RTU, ASCII, RTU qua TCP) | **Truyền thông** → **+** → **Modbus** | Khai báo địa chỉ thanh ghi. Xem [Kết nối Modbus](guide:modbus-tcp) |
| MQTT | **Truyền thông** → **+** → **MQTT** | Mỗi tag đọc một topic. Xem [Kết nối MQTT](guide:mqtt) |
| TCP/IP | Chưa hỗ trợ (chưa thêm được từ giao diện) | Dùng Modbus TCP, OPC UA hoặc MQTT |
| SQL (PostgreSQL, MySQL, SQL Server) | Tab **Database** | Tag lấy từ ô của kết quả truy vấn. Xem [Tag từ cơ sở dữ liệu (SQL)](guide:database-query) |
| HTTP API | Tab **REST API** | Hàm REST lưu sẵn. Xem [HTTP API và REST API](guide:http-rest-api) |

## Trạng thái kết nối

Chấm màu ở góc biểu tượng của mỗi kết nối:

| Chấm | Ý nghĩa |
|---|---|
| Xanh | **Đã kết nối** |
| Đỏ | **Mất kết nối** |
| Xám | **Chưa xác định trạng thái** (chưa kiểm tra, hoặc loại kết nối chưa có chức năng kiểm tra) |

Danh sách tự cập nhật định kỳ (khoảng 15 giây). Bấm nút làm mới (**Làm mới kết nối**) ở đầu tab để cập nhật ngay.

Riêng **Modbus** không tự dò: trạng thái chỉ đổi khi bạn bấm **Kiểm tra kết nối**, vì mỗi lần kiểm tra thật sự đọc PLC. Kết quả cũ hơn khoảng 2 phút hiện là **Kết quả cũ**.

### Kiểm tra kết nối

- Khi bạn **Tạo kết nối** (OPC UA, MQTT), FineDesign kiểm tra ngay và báo: **Đã tạo và kiểm tra kết nối thành công**, hoặc cảnh báo nếu máy chủ chưa phản hồi hay kiểm tra thất bại. Kết nối vẫn được lưu dù kiểm tra lỗi.
- Modbus: dùng **Kiểm tra kết nối** trong menu **...** hoặc trong hộp thoại **Quản lý Modbus**.
- MQTT: nút **Kiểm tra kết nối** trong hộp thoại quản lý biến của kết nối.

## Xóa kết nối

Chọn **...** → **Xóa kết nối**. Hộp thoại cho biết số biến và binding widget sẽ bị xóa theo, và bạn phải gõ lại tên kết nối để xác nhận. Không thể hoàn tác. Nếu có project đang chạy dùng kết nối, hãy dừng project đó trước.

## Sự cố thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| **Tên kết nối đã tồn tại.** / **Đã có kết nối dùng endpoint này.** | Đổi tên hoặc endpoint khác trong dự án. |
| **Endpoint phải có dạng giao-thức://địa-chỉ.** | Nhập đủ tiền tố, ví dụ `opc.tcp://192.168.1.10:4840`. |
| Báo **Mất kết nối** hoặc "host is not allowed" | Máy chủ chỉ được kết nối tới các địa chỉ nằm trong danh sách cho phép (`OPC_UA_ALLOWED_HOSTS`, `MODBUS_ALLOWED_HOSTS`, `MQTT_ALLOWED_HOSTS` trong `.env`). Nhờ người quản trị thêm IP của thiết bị. |
| Một giao thức không hoạt động trên toàn hệ thống | Người quản trị có thể tắt driver bằng `ENABLED_DRIVERS`. |
| Xanh nhưng widget không có số liệu | Mở tag trong **Quản lý biến** và xem **Chất lượng** của giá trị, xem [Biến nội bộ, xem và ép giá trị tag](guide:variables-tags). |
