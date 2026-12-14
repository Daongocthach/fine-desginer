Bài này dành cho quản trị viên: tạo và quản lý tài khoản người dùng, hiểu các vai trò (Quản trị viên, Kỹ sư, Vận hành, Khách) và bật/tắt quyền cho từng vai trò.

Các trang này nằm trong nhóm **Quản trị** của thanh điều hướng bên trái. Bạn chỉ thấy **Người dùng** nếu vai trò của bạn có quyền **Quản lý người dùng**, và **Vai trò & Quyền** nếu có quyền **Quản lý role và permission**.

## Vai trò và quyền

Mỗi tài khoản có đúng một vai trò. Hệ thống có sẵn bốn vai trò:

| Vai trò | Mã | Mô tả mặc định |
| --- | --- | --- |
| **Quản trị viên** | `ADMIN` | Toàn quyền quản trị hệ thống; luôn giữ mọi quyền |
| **Kỹ sư** | `ENGINEER` | Thiết kế và cấu hình dự án (mặc định có quyền tạo dự án và truy cập Designer) |
| **Vận hành** | `OPERATOR` | Vận hành hệ thống; chỉ xem, không có quyền vào trình thiết kế mặc định |
| **Khách** | `VIEWER` | Chỉ xem dữ liệu được cấp |

Tài khoản tự đăng ký mới (nếu máy chủ cho phép) có vai trò **Khách**.

Các quyền thường gặp:

| Quyền | Ý nghĩa |
| --- | --- |
| **Truy cập Designer** | Mở trình thiết kế và xem trước các dự án được phân quyền |
| **Tạo dự án** | Thấy nút **Tạo dự án** / **Nhập dự án** |
| **Quản lý người dùng** | Mở trang **Người dùng** (và trang nhật ký, xem [Nhật ký hoạt động](guide:audit-logs)) |
| **Quản lý role và permission** | Mở trang **Vai trò & Quyền** |
| **Quản lý kết nối** | Tạo, sửa, xoá kết nối dùng chung |

Quyền ở đây là quyền hệ thống. Quyền của một người trên từng dự án (Xem, Chỉnh sửa, Quản trị) đặt riêng, xem [Thêm thành viên vào dự án](guide:project-members). Hai lớp này cùng tác động: vai trò không có **Truy cập Designer** không sửa được dự án dù là thành viên quản trị.

## Quản lý người dùng

Vào **Quản trị → Người dùng**. Bảng hiển thị **Họ tên**, **Vai trò**, **Trạng thái** và **Thao tác**.

- Dùng các nhãn **Tất cả**, **Đang hoạt động**, **Đã khoá** để lọc theo trạng thái.
- Lọc theo vai trò bằng danh sách **Vai trò**.
- Tìm bằng ô **Tìm theo tên hoặc tên đăng nhập…**.

### Thêm người dùng

1. Bấm **Thêm người dùng**.
2. Nhập **Họ và tên** (ví dụ "Nguyễn Văn An").
3. Nhập **Tên đăng nhập**: chỉ gồm chữ thường, số và dấu chấm, không dấu (ví dụ `nguyenvanan`). Không đổi được sau khi tạo.
4. Nhập **Mật khẩu** (3 đến 72 ký tự).
5. Chọn **Vai trò** và **Trạng thái** (**Hoạt động** hoặc **Đã khoá**).
6. Bấm **Thêm người dùng**.

### Sửa, đặt lại mật khẩu, khoá, xoá

1. Ở cột **Thao tác**, bấm biểu tượng ba chấm rồi chọn **Chỉnh sửa**.
2. Đổi **Họ và tên**, **Vai trò** hoặc **Trạng thái**. Tài khoản **Đã khoá** không thể đăng nhập.
3. Để đổi mật khẩu cho người đó, bấm **Đặt lại mật khẩu**, nhập **Mật khẩu mới**. Mọi phiên đăng nhập hiện có của người đó bị đăng xuất.
4. Bấm **Lưu thay đổi**.

Để xoá, chọn **Xoá** trong menu ba chấm rồi xác nhận **Xóa người dùng**. Hành động không hoàn tác được và toàn bộ quyền liên quan bị thu hồi.

### Những giới hạn do máy chủ áp dụng

- Không xoá được chính tài khoản của bạn (mục xoá bị tắt).
- Phải còn ít nhất một quản trị viên đang hoạt động: không hạ vai trò, khoá hoặc xoá quản trị viên cuối cùng.
- Chỉ quản trị viên được sửa tài khoản quản trị viên.
- Người không phải quản trị viên chỉ quản lý được tài khoản và chỉ gán được những vai trò có quyền không vượt quá quyền của chính mình. Vai trò vượt quyền không xuất hiện trong danh sách chọn, và menu thao tác của tài khoản vượt quyền bị tắt.

## Quản lý vai trò và quyền

Vào **Quản trị → Vai trò & Quyền**. Trang là một ma trận: mỗi cột là một vai trò, mỗi hàng là một quyền (cột **Danh sách quyền**).

### Bật/tắt quyền cho vai trò

1. Tìm hàng quyền cần chỉnh.
2. Chọn hoặc bỏ chọn ô ở cột vai trò tương ứng. Thay đổi lưu ngay.

Ô bị tắt (không bấm được) khi:

- Cột là vai trò **Quản trị viên**: luôn giữ mọi quyền.
- Bạn không phải quản trị viên và cột là vai trò của chính bạn (không tự đổi quyền của mình).
- Bạn không phải quản trị viên và muốn cấp một quyền mà bạn không có. Bạn vẫn gỡ quyền được.

### Thêm vai trò mới

1. Bấm **Thêm vai trò**.
2. Nhập **Mã** (chữ in hoa, số và dấu gạch dưới, bắt đầu bằng chữ cái, ví dụ `SUPERVISOR`), **Tên hiển thị** và **Mô tả** (tuỳ chọn).
3. Bấm **Tạo mới**.

Vai trò mới chưa có quyền nào. Hãy bật các quyền cần thiết trong ma trận rồi mới gán cho người dùng ở trang **Người dùng**.

> [!WARNING]
> Đổi quyền của một vai trò áp dụng cho mọi người đang giữ vai trò đó. Hãy cấp quyền tối thiểu cần thiết, đặc biệt với **Quản lý người dùng** và **Quản lý role và permission**.

## Sự cố thường gặp

- **Không thấy mục Quản trị**: vai trò của bạn chưa có quyền **Quản lý người dùng** hoặc **Quản lý role và permission**.
- **Không chọn được vai trò khi tạo người dùng**: bạn chỉ chọn được vai trò có quyền nằm trong phạm vi quyền của bạn.
- **Không hạ được quản trị viên**: phải còn ít nhất một quản trị viên hoạt động khác.
