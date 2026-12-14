Tổng hợp các câu hỏi thường gặp khi dùng FineDesign, chia theo chủ đề. Nếu không thấy câu trả lời, xem [Xử lý sự cố](guide:troubleshooting) hoặc [Góp ý và liên hệ hỗ trợ](guide:feedback-support).

## Bắt đầu

### Vì sao tôi không tạo được dự án hoặc không mở được trình thiết kế?

Tài khoản mới đăng ký mặc định có vai trò **Khách** (chỉ xem), chưa được tạo dự án hay vào trình thiết kế. Hãy liên hệ quản trị viên để được cấp vai trò phù hợp hoặc được thêm vào dự án. Xem [Người dùng và vai trò](guide:users-roles) và [Thêm thành viên vào dự án](guide:project-members).

### Quyền Xem, Chỉnh sửa và Quản trị trong dự án khác nhau thế nào?

**Xem (VIEW)** cho phép theo dõi dự án và giá trị tag. **Chỉnh sửa (EDIT)** cho phép sửa màn hình, tag, mã và bản dịch. **Quản trị (ADMIN)** có thêm quyền đổi thông tin dự án, khởi động hoặc dừng, xuất bản, quản lý thành viên và xóa dự án.

### Làm sao đổi ngôn ngữ hoặc bật chế độ tối?

Vào **Cài đặt**, mục **Tiện ích**: bật **Chế độ tối** và chọn **Ngôn ngữ** (Tiếng Việt, English, 中文). Lựa chọn được lưu trên trình duyệt đang dùng. Xem [Tài khoản và tuỳ chọn cá nhân](guide:account).

## Thiết kế màn hình

### Thiết kế có được lưu tự động không?

Có. Trình thiết kế tự lưu ngay sau khi bạn chỉnh sửa và hiển thị trạng thái **Đang lưu…**, **Đã lưu** hoặc **Lưu thất bại**. Nhấn `Ctrl+S` (`⌘S` trên macOS) để lưu ngay. Nếu màn hình bị sửa ở nơi khác, thanh trên hiện **Thay đổi ở nơi khác**. Về làm việc nhiều người cùng lúc, xem [Cùng chỉnh sửa thời gian thực](guide:realtime-collaboration).

### Tôi lỡ xóa một tiện ích, có khôi phục được không?

Nhấn `Ctrl+Z` (`⌘Z`) để hoàn tác, `Ctrl+Shift+Z` hoặc `Ctrl+Y` để làm lại. Lịch sử hoàn tác chỉ tồn tại trong lần mở trình thiết kế hiện tại và mất khi tải lại trang. Xem [Phím tắt](guide:shortcuts).

### Làm sao tạo cửa sổ popup?

Tạo màn hình loại Popup, thiết kế nội dung, rồi thêm hành động **Mở popup** vào nút và chọn màn hình đó. Cấu hình **Popup** của màn hình điều khiển vị trí và lớp nền. Xem [Màn hình, master, popup và điều hướng](guide:screens-navigation).

### Trợ lý Thiết kế AI hoạt động thế nào?

Mô tả màn hình bạn muốn; Trợ lý trao đổi để thống nhất kế hoạch và bố cục rồi tạo đề xuất để bạn xem trước. Thay đổi chỉ được áp dụng khi bạn đồng ý. Có thể đính kèm tối đa 3 ảnh tham khảo cho mỗi tin nhắn (PNG, JPEG hoặc WebP, tối đa 10 MB mỗi ảnh) nếu model hỗ trợ ảnh. Xem [Trò chuyện với AI Agent](guide:ai-agent-chat).

### Tôi có thể dùng ảnh của mình trên màn hình không?

Có. Widget ảnh và ảnh nền màn hình nhận tệp JPEG, PNG hoặc WebP tối đa 5 MB. Ảnh tải lên được lưu trên máy chủ và ai có đường dẫn ảnh đều xem được, vì vậy đừng tải lên ảnh chứa thông tin nhạy cảm. Xem [Ảnh, video và HTML](guide:media).

## Dữ liệu và kết nối

### FineDesign hỗ trợ những giao thức nào?

OPC UA, Modbus (TCP, RTU, ASCII, RTU qua TCP) và MQTT truyền dữ liệu thời gian thực: kiểm tra kết nối, khai báo tag, đọc và ghi giá trị. MQTT đọc từng topic (lấy được một trường trong payload JSON) và ghi bằng cách publish. Ngoài ra có tag lấy từ cơ sở dữ liệu SQL và từ HTTP API. Loại kết nối TCP/IP chưa thêm được từ giao diện. Xem [Tổng quan kết nối và tag](guide:connections-overview).

### Kết nối và tag khác nhau thế nào?

Kết nối là đường nối tới một thiết bị hoặc máy chủ dữ liệu, và thuộc riêng từng dự án (dự án khác không dùng được). Tag (biến) là một giá trị cụ thể trên kết nối đó, được tạo từ node hoặc địa chỉ của kết nối; một lần tạo được tối đa 500 tag.

### Điều gì xảy ra khi xóa một kết nối?

Mọi tag tạo từ kết nối đó, cùng các liên kết biến của widget tới những tag này, bị xóa và không thể hoàn tác. Hộp thoại xác nhận cho biết số lượng bị ảnh hưởng và yêu cầu gõ lại tên kết nối. Nếu dự án đang chạy và dùng kết nối này, hãy dừng dự án trước.

### Vì sao trình thiết kế và Xem trước không hiển thị giá trị trực tiếp?

Trình thiết kế (khi bật **Mô phỏng**) và **Xem trước** chỉ đọc giá trị trực tiếp khi dự án đã dừng. Khi dự án đang chạy, dữ liệu trực tiếp dành cho Runtime. Xem [Giả lập và xem trước](guide:simulator-preview).

## Xuất bản và Runtime

### Xem trước và Runtime khác nhau thế nào?

Xem trước hiển thị bản thiết kế đã lưu của một màn hình. Runtime hiển thị phiên bản đã xuất bản mới nhất của cả dự án, bắt đầu từ màn hình khởi động.

### Vì sao tôi không xuất bản được dự án?

Xuất bản cần quyền Quản trị (ADMIN) của dự án và dự án phải có màn hình khởi động, tức là có ít nhất một màn hình. Xem [Xuất bản và chạy Runtime](guide:publish-runtime).

### Vì sao Runtime không có dữ liệu?

Runtime chỉ nhận dữ liệu trực tiếp khi dự án đã được xuất bản và đang ở trạng thái **ĐANG CHẠY**. Hãy kiểm tra trạng thái dự án và kết nối của các tag.

### Phiên bản xuất bản được đánh số thế nào?

Mỗi lần xuất bản tạo một phiên bản mới và giữ lại các phiên bản trước. Runtime luôn dùng phiên bản sẵn sàng mới nhất. Xem [Bản phát hành (Releases)](guide:releases).

### Runtime có cần đăng nhập không?

Không. Runtime không có tài khoản, vai trò hay đăng nhập riêng; ai mở được địa chỉ Runtime đều dùng được. Hãy chỉ cho phép các máy tin cậy trong mạng nội bộ truy cập.

## Tài khoản và bảo mật

### Làm sao đổi mật khẩu?

Vào trang **Tài khoản**, thẻ **Bảo mật**, bấm **Đổi mật khẩu**. Sau khi đổi, mọi phiên đăng nhập của bạn kết thúc nên bạn cần đăng nhập lại trên các thiết bị.

### Tôi quên mật khẩu thì làm sao?

Hệ thống chưa có chức năng tự đặt lại mật khẩu. Hãy liên hệ quản trị viên để được đặt mật khẩu mới.

### Tôi có đổi được tên đăng nhập hoặc vai trò không?

Bạn chỉ đổi được **Tên hiển thị** trong trang **Tài khoản**. Tên đăng nhập là cố định, còn vai trò do quản trị viên phân công.

### Phiên đăng nhập kéo dài bao lâu?

Phiên đăng nhập có hiệu lực tối đa 7 ngày kể từ lúc đăng nhập (mặc định, tùy cấu hình máy chủ). Chọn **Đăng xuất** trong **Cài đặt** để kết thúc phiên trên thiết bị đang dùng.
