Bài này giúp bạn đăng nhập, quản lý hồ sơ cá nhân, đổi mật khẩu và chọn ngôn ngữ, giao diện sáng/tối cho FineDesign.

## Đăng nhập và đăng ký

### Đăng nhập

1. Mở địa chỉ FineDesign trên trình duyệt. Nếu chưa đăng nhập, bạn sẽ thấy màn hình **Đăng nhập** ("Dùng tài khoản được admin cấp").
2. Nhập **Tên đăng nhập** và **Mật khẩu**. Bấm biểu tượng con mắt trong ô mật khẩu để hiện/ẩn mật khẩu.
3. Giữ hoặc bỏ chọn **Ghi nhớ đăng nhập** tuỳ ý (mặc định đang chọn).
4. Bấm **Đăng nhập**. Nếu sai thông tin, hệ thống báo **Đăng nhập thất bại** hoặc thông báo lỗi do máy chủ trả về.

### Đăng ký tài khoản mới

Liên kết **Tạo tài khoản** (dưới nút đăng nhập) chỉ xuất hiện khi máy chủ cho phép tự đăng ký. Cấu hình `ALLOW_REGISTRATION` của máy chủ mặc định là bật khi chạy môi trường phát triển và tắt khi chạy production. Nếu không thấy liên kết này, hãy nhờ quản trị viên tạo tài khoản cho bạn (xem [Người dùng và vai trò](guide:users-roles)).

1. Bấm **Tạo tài khoản**.
2. Điền **Họ và tên**, **Tên đăng nhập**, **Mật khẩu**, **Xác nhận mật khẩu**.
3. Bấm **Tạo tài khoản**. Đăng ký xong, bạn được đưa thẳng vào hệ thống.

Giới hạn nhập: họ tên và tên đăng nhập tối đa 100 ký tự; mật khẩu từ 3 đến 72 ký tự.

### Đăng xuất

Có thể đăng xuất từ trang **Tài khoản** (mục **Bảo mật**) hoặc từ **Cài đặt** (mục **Hỗ trợ, pháp lý & phiên làm việc**). Hệ thống hỏi xác nhận **Đăng xuất tài khoản**, bấm **Đăng xuất** để kết thúc phiên.

## Hồ sơ cá nhân

Mở trang **Tài khoản** từ thanh điều hướng bên trái (mục **Tài khoản**). Trang gồm ba thẻ.

### Thông tin tài khoản

| Trường | Ý nghĩa |
| --- | --- |
| **Tên hiển thị** | Có thể sửa (tối đa 100 ký tự). Đây là tên người khác thấy |
| **Tên đăng nhập** | Chỉ đọc, ghi chú "Không thể thay đổi" |
| **Vai trò** | Chỉ đọc, "Do quản trị viên cấp" |
| **Trạng thái tài khoản** | Chỉ đọc, kèm ngày "Kích hoạt từ ..." |

Để đổi tên hiển thị: sửa ô **Tên hiển thị**, rồi bấm **Lưu thay đổi**. Bấm **Hủy** để bỏ phần đã sửa. Hai nút này chỉ bật khi bạn đã thay đổi nội dung.

### Đổi mật khẩu

1. Ở thẻ **Bảo mật**, mục **Mật khẩu**, bấm **Đổi mật khẩu**.
2. Nhập **Mật khẩu hiện tại**, **Mật khẩu mới** và **Xác nhận mật khẩu mới**. Thanh độ mạnh hiển thị **Yếu**, **Trung bình**, **Khá** hoặc **Mạnh** khi bạn gõ.
3. Bấm **Cập nhật mật khẩu**. Mật khẩu mới phải có ít nhất 3 ký tự và hai ô mới phải khớp nhau.

### Xoá tài khoản

Thẻ **Vùng nguy hiểm** có nút **Xoá tài khoản**. Thao tác này xoá vĩnh viễn tài khoản, token truy cập, phiên đăng nhập và quyền thành viên dự án, không thể hoàn tác.

1. Bấm **Xoá tài khoản**.
2. Nhập đúng tên đăng nhập của bạn và mật khẩu hiện tại. Nút **Xoá vĩnh viễn** chỉ bật khi tên đăng nhập khớp chính xác và đã nhập mật khẩu.
3. Bấm **Xoá vĩnh viễn**. Bạn bị đăng xuất ngay sau đó.

> [!WARNING]
> Hệ thống từ chối xoá nếu bạn là quản trị viên hoạt động cuối cùng (hãy cấp quyền quản trị cho người khác trước) hoặc nếu bạn vẫn đang sở hữu dự án (hãy xoá các dự án của mình trước).

## Ngôn ngữ và giao diện

Ngôn ngữ giao diện hiện có: **Tiếng Việt**, **English**, **中文**. Có ba cách đổi:

- Trên máy tính, ở cụm nút nhỏ phía trên cùng (cạnh nút chuyển giao diện sáng/tối).
- Trong **Cài đặt**, thẻ **Tuỳ chọn**, mục **Ngôn ngữ** ("Ngôn ngữ hiển thị của giao diện"): chọn trong danh sách thả xuống.
- Trong trình thiết kế trên điện thoại: **Menu dự án**, mục **Ngôn ngữ**.

Giao diện tối: trong **Cài đặt → Tuỳ chọn**, bật công tắc **Chế độ tối** ("Giao diện tối, dịu mắt khi làm việc ban đêm"). Trong trình thiết kế trên điện thoại, mục **Giao diện** trong **Menu dự án** cũng đổi sáng/tối.

> [!NOTE]
> Ngôn ngữ ở đây chỉ là ngôn ngữ của giao diện FineDesign. Ngôn ngữ hiển thị của màn hình SCADA do dự án quy định, xem [Đa ngôn ngữ cho dự án](guide:project-languages).

## Trang Cài đặt

Vào **Cài đặt** từ thanh điều hướng. Trang gồm các thẻ theo thứ tự:

| Thẻ | Nội dung |
| --- | --- |
| **Tài nguyên máy chủ** | RAM, bộ nhớ tiến trình, ổ đĩa, hệ điều hành và uptime của máy chủ, tự cập nhật theo chu kỳ; có nút **Làm mới** |
| **Cập nhật phần mềm** | Phiên bản hiện tại, nút **Kiểm tra cập nhật**, bộ cài 1-click khi có bản mới |
| **Kết nối & Tích hợp** | **Đường dẫn kết nối** (địa chỉ để thiết bị trong xưởng truy cập FineDesign, có nút sao chép) và **Token truy cập (MCP)** với nút **Quản lý token** |
| **Tuỳ chọn** | **Ngôn ngữ** và **Chế độ tối** |
| **Hỗ trợ, pháp lý & phiên làm việc** | **Trung tâm trợ giúp**, **Gửi phản hồi**, điều khoản, quyền riêng tư và **Đăng xuất** |

Token truy cập dùng để kết nối công cụ AI bên ngoài, xem [Kết nối MCP](guide:mcp-connect).

## Thông tin thiết bị

Trang **Thông tin thiết bị** cho biết trình duyệt đang chạy FineDesign trên thiết bị nào: hệ điều hành, màn hình, trình duyệt, mạng, ứng dụng. Mở trang này từ **Trung tâm trợ giúp**, thẻ **Vẫn cần hỗ trợ?**, nút **Thông tin thiết bị**.

1. Bấm **Sao chép thông tin** để lấy báo cáo dạng văn bản.
2. Dán vào email hoặc phản hồi gửi hỗ trợ, xem [Góp ý và liên hệ hỗ trợ](guide:feedback-support).

Thông tin chỉ được đọc ngay trên thiết bị của bạn và không gửi lên máy chủ trừ khi bạn chủ động sao chép hoặc đính kèm vào phản hồi. Trình duyệt giới hạn một số thông số (RAM chỉ là giá trị gần đúng, có mục chỉ có trên Chrome hoặc Edge, không đọc được số sê-ri hay địa chỉ MAC).
