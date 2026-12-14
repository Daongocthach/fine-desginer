Bài này hướng dẫn kết nối FineDesign tới một OPC UA server, duyệt cây node và biến các node thành tag dùng cho widget.

## Trước khi bắt đầu

Bạn cần biết endpoint của OPC UA server, thường có dạng `opc.tcp://<địa-chỉ-IP>:4840`. Máy chạy FineDesign phải truy cập được địa chỉ này qua mạng.

> [!NOTE]
> Giao diện hiện tạo kết nối OPC UA ở chế độ **Anonymous** và **Security None** (không mã hóa, không cần tài khoản). Form không có ô nhập tài khoản, chọn security mode/policy hay chứng chỉ. Server OPC UA của bạn phải cho phép truy cập ẩn danh không bảo mật.

## Tạo kết nối

1. Trong Designer, chọn tab **Truyền thông** ở thanh bên trái.
2. Bấm dấu **+** (**Thêm kết nối**) rồi chọn **OPC UA**.
3. Điền các trường trong hộp thoại **Thêm kết nối OPC UA**.
4. Bấm **Tạo kết nối**.

| Tham số | Ý nghĩa | Ghi chú |
|---|---|---|
| **Tên kết nối** | Tên hiển thị trong danh sách | Tối đa 150 ký tự, không trùng trong dự án. Gợi ý sẵn: `OPC UA Simulator` |
| **Endpoint** | Địa chỉ OPC UA server | Phải bắt đầu bằng `opc.tcp://`, không chèn tài khoản/mật khẩu vào URL. Gợi ý sẵn: `opc.tcp://localhost:4840/FINE/Simulator`. Không trùng endpoint đã có |

Sau khi tạo, FineDesign tự kiểm tra kết nối và hiện thông báo kết quả. Dòng kết nối có chấm xanh khi đã kết nối, đỏ khi mất kết nối (xem [Tổng quan kết nối và tag](guide:connections-overview)).

Muốn đổi tên hoặc endpoint: chọn **...** → **Sửa kết nối**.

## Duyệt node và tạo tag

1. Ở tab **Truyền thông**, bấm vào dòng kết nối OPC UA. Cửa sổ duyệt mở ra với tên kết nối ở thanh tiêu đề.
2. Mở thư mục **Đối tượng (Objects)** ở khung bên trái và mở rộng từng nhánh để tìm biến. Nếu một cấp có quá nhiều node, hệ thống hiện cảnh báo và bạn cần mở từng Object con để xem tiếp.
3. Hoặc gõ vào ô tìm kiếm **Tìm biến theo tên hoặc NodeId...** để tìm nhanh. Nếu kết quả đạt giới hạn, hãy nhập từ khóa cụ thể hơn.
4. Bấm vào một node để xem chi tiết ở khung bên phải: **Giá trị hiện tại** (**Giá trị**, **Chất lượng**, **Thời điểm**), **Kiểu dữ liệu**, **Định danh (Identifier)**, **Tên duyệt (Browse Name)** và **Không gian tên (Namespace)**.
5. Rê chuột vào node kiểu **Biến (Variable)**, bấm dấu **+** (**Tạo tag**), nhập **Tên tag** (mặc định là tên hiển thị của node) rồi bấm nút xác nhận.
6. Thông báo **Đã tạo tag "..."** xuất hiện, node chuyển sang trạng thái **Đã có tag**.

Chỉ node là Variable và đọc được hoặc ghi được mới tạo tag được. Tag lưu `NodeId` làm địa chỉ, lấy kiểu dữ liệu từ node. Nếu node không cho đọc giá trị, khung chi tiết báo **Node này không đọc được giá trị.**

> [!TIP]
> Cần quyền chỉnh sửa dự án (EDIT hoặc ADMIN) để tạo tag. Người chỉ có quyền xem vẫn duyệt được cây node.

Sau khi tạo, tag xuất hiện trong tab **Quản lý biến** và gắn được vào widget (xem [Gắn dữ liệu cho widget](guide:data-binding)).

## Cách FineDesign đọc dữ liệu

Giá trị tag OPC UA được máy chủ theo dõi bằng subscription (lấy mẫu mỗi 250 ms), nên giá trị đổi trên thiết bị sẽ về widget ngay mà không cần thiết lập chu kỳ. Khi mất liên lạc, phiên làm việc bị hủy và lần truy cập kế tiếp sẽ kết nối lại.

## Sự cố thường gặp

| Hiện tượng | Nguyên nhân và cách xử lý |
|---|---|
| **Đã tạo kết nối nhưng server chưa phản hồi** | Sai IP/cổng, tường lửa chặn hoặc server OPC UA chưa chạy. Mở endpoint từ máy FineDesign để thử. |
| **OPC UA endpoint host is not allowed** | Máy chủ FineDesign chỉ nối tới địa chỉ có trong `OPC_UA_ALLOWED_HOSTS` (file `.env`). Nhờ người quản trị thêm IP của OPC UA server rồi khởi động lại dịch vụ server. |
| **Endpoint phải có dạng giao-thức://địa-chỉ.** | Thiếu tiền tố `opc.tcp://`. |
| Server yêu cầu tài khoản, chứng chỉ hoặc mã hóa | Giao diện hiện chưa hỗ trợ. Cấu hình server cho phép Anonymous / Security None, hoặc dùng cổng trung gian. |
| **Không thể duyệt OPC UA nodes.** | Kết nối đang lỗi. Kiểm tra trạng thái kết nối rồi bấm **Làm mới** trong cửa sổ duyệt. |
| Không thấy nút **+** tạo tag | Node không phải Variable, đã có tag, hoặc bạn không có quyền chỉnh sửa. |
