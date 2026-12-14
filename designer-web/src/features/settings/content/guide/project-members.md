Bài này hướng dẫn thêm người khác vào dự án, đổi quyền của họ trên dự án và gỡ họ ra. Cần có sẵn tài khoản của người đó (xem [Người dùng và vai trò](guide:users-roles)).

## Hai lớp phân quyền

Quyền của một người trên một dự án được tính từ hai lớp:

1. **Vai trò hệ thống** của tài khoản: **Quản trị viên** (ADMIN), **Kỹ sư** (ENGINEER), **Vận hành** (OPERATOR), **Khách** (VIEWER) hoặc vai trò tuỳ chỉnh, do quản trị viên cấp (xem [Người dùng và vai trò](guide:users-roles)).
2. **Quyền trong dự án** của người đó, đặt ở hộp **Thành viên dự án**: **Xem (VIEW)**, **Chỉnh sửa (EDIT)**, **Quản trị (ADMIN)**.

| Quyền trong dự án | Làm được gì |
| --- | --- |
| **Xem (VIEW)** | Chỉ xem dự án; thay đổi không được lưu |
| **Chỉnh sửa (EDIT)** | Thiết kế: sửa màn hình, widget, tag... |
| **Quản trị (ADMIN)** | Toàn quyền với dự án: sửa thông tin, bắt đầu/dừng, xuất bản, lưu trữ, xoá, quản lý thành viên |

Một người không phải thành viên thì không thấy dự án trong danh sách. Riêng tài khoản có vai trò hệ thống **ADMIN** luôn thấy và có toàn quyền với mọi dự án mà không cần là thành viên.

> [!NOTE]
> Tài khoản có vai trò **Vận hành** (OPERATOR), **Khách** (VIEWER), hoặc vai trò không có quyền **Truy cập Designer**, luôn bị giới hạn ở mức **Xem** trên mọi dự án dù được gán **Chỉnh sửa** hay **Quản trị**. Những tài khoản không có quyền **Truy cập Designer** còn không mở được trình thiết kế. Muốn người đó thiết kế, hãy nhờ quản trị viên đổi vai trò hệ thống (ví dụ **Kỹ sư**).

## Mở danh sách thành viên

1. Vào **Dự án**.
2. Ở dự án cần quản lý, bấm biểu tượng **Quản lý thành viên** (dạng lưới), hoặc mở menu ba chấm (dạng bảng) rồi chọn **Quản lý thành viên**, hoặc bấm vào cụm avatar ở cột **Thành viên**.
3. Hộp **Thành viên dự án** hiện ra, có phần thêm thành viên ở trên và danh sách **Thành viên** ở dưới.

Menu này chỉ hiện với người quản trị dự án; người được cấp quyền **Thêm thành viên** (xem bên dưới) mở được hộp qua cụm avatar.

## Thêm thành viên

1. Bấm ô **Chọn người dùng…** rồi gõ tên hoặc tên đăng nhập vào ô **Tìm theo tên hoặc username…**. Danh sách chỉ gồm người dùng đang hoạt động và chưa là thành viên, tối đa 50 kết quả mỗi lần tìm.
2. Chọn người dùng.
3. Chọn **Quyền hạn**: **Xem (VIEW)**, **Chỉnh sửa (EDIT)** hoặc **Quản trị (ADMIN)**.
4. (Chỉ quản trị dự án thấy) Tuỳ chọn **Cho phép người này thêm thành viên khác**.
5. Bấm **Thêm**. Thông báo "Đã thêm thành viên vào dự án!" hiện ra.

Nếu không tìm thấy ai, bạn thấy "Không tìm thấy người dùng phù hợp": người đó chưa có tài khoản, đang bị khoá hoặc đã là thành viên.

## Đổi quyền và gỡ thành viên

Chỉ quản trị dự án mới sửa được danh sách.

1. Trong danh sách **Thành viên**, đổi quyền bằng danh sách thả xuống bên phải tên.
2. Bấm nút ba chấm để:
   - Bật/tắt **Thêm thành viên** (cho người có quyền **Xem** hoặc **Chỉnh sửa** được tự thêm người khác; với người **Quản trị** mục này luôn có sẵn).
   - Chọn **Xóa khỏi dự án**, rồi xác nhận ở hộp **Xóa thành viên?**. Người đó mất quyền truy cập dự án ngay.

Chủ dự án có huy hiệu **Chủ dự án**. Chủ dự án không bị gỡ được và luôn giữ quyền **Quản trị (ADMIN)**.

## Quyền Thêm thành viên

Quyền **Thêm thành viên** cho phép một người không phải quản trị vẫn mời được người khác, với hai giới hạn do máy chủ kiểm tra:

- Chỉ thêm được người có quyền không cao hơn quyền của chính mình (người **Chỉnh sửa** không thể thêm ai làm **Quản trị**).
- Không thể trao tiếp quyền **Thêm thành viên** cho người khác; chỉ quản trị dự án làm được.

Người này chỉ thêm, không đổi quyền hay xoá được thành viên hiện có.

## Sự cố thường gặp

- **Không thấy nút Quản lý thành viên**: bạn không phải quản trị dự án hoặc không được cấp **Thêm thành viên**.
- **"Cannot grant a permission higher than your own"** hoặc lỗi tương tự khi thêm: quyền bạn chọn cao hơn quyền của bạn trong dự án. Chọn quyền thấp hơn.
- **Đã gán Chỉnh sửa nhưng người đó vẫn không sửa được**: kiểm tra vai trò hệ thống của họ (Vận hành, Khách hoặc vai trò thiếu quyền **Truy cập Designer** chỉ được xem).
- **Người dùng đã là thành viên**: hệ thống từ chối thêm lần hai. Đổi quyền trong danh sách thay vì thêm mới.
