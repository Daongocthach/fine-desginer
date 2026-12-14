Bài này hướng dẫn tạo dự án mới, nhập dự án từ gói ZIP, tìm kiếm và sắp xếp danh sách, bắt đầu/dừng, lưu trữ hoặc xoá dự án.

Mỗi dự án chứa toàn bộ màn hình, widget, tag, kết nối và cấu hình của một ứng dụng SCADA/HMI.

## Danh sách dự án

Vào mục **Dự án** ở thanh điều hướng bên trái. Bạn chỉ thấy các dự án mà bạn là thành viên (người tạo dự án tự động là thành viên quản trị); tài khoản quản trị hệ thống thấy tất cả dự án.

- **Tất cả dự án** và **Lưu trữ**: hai tab ở góc trái, kèm số lượng dự án.
- **Sắp xếp theo**: chọn kiểu sắp xếp (ví dụ mới cập nhật, nhiều Tags nhất, nhiều Screens nhất).
- Ô tìm kiếm **Tìm kiếm dự án…** lọc theo tên.
- Nút **Dạng bảng** / **Dạng lưới** chuyển cách hiển thị.

Ở dạng bảng có các cột **Dự án** (kèm mã dự án), **Trạng thái**, **Mô tả**, **Thành viên** và **Thao tác**. Ở dạng lưới, mỗi thẻ có thêm số **Màn hình** và số tag, cùng các nút thao tác ở chân thẻ.

Bấm vào tên dự án (hoặc ảnh/biểu tượng) để mở dự án trong trình thiết kế, xem [Làm quen trình thiết kế](guide:designer-tour). FineDesign mở màn hình khởi động (startup) của dự án. Dự án chưa có màn hình nào sẽ được tạo sẵn một màn hình khởi động mặc định.

Nhãn **Trạng thái** gồm **Đang chạy**, **Đã dừng** hoặc **Bản nháp** (dự án chưa từng xuất bản).

> [!NOTE]
> Người dùng có vai trò vận hành (OPERATOR) chỉ thấy liên kết mở bản xuất bản của dự án, không có menu thao tác quản lý. Xem [Người dùng và vai trò](guide:users-roles).

## Tạo dự án mới

Nút **Tạo dự án** chỉ hiện khi tài khoản của bạn có quyền tạo dự án.

1. Ở trang **Dự án**, bấm **Tạo dự án**.
2. Trong hộp **Tạo dự án mới**, nhập **Tên dự án** (bắt buộc, ví dụ "Quản lý kho xưởng").
3. Chọn hình đại diện ở mục **Biểu tượng**: chọn một biểu tượng trong danh sách (có ô **Tìm biểu tượng...**) hoặc tải ảnh lên bằng dấu cộng. Ảnh hỗ trợ JPEG, PNG, WebP, tối đa 5 MB, và chỉ được tải lên khi bạn bấm lưu.
4. Nhập **Mô tả** nếu muốn (tuỳ chọn).
5. Bấm **Tạo dự án**. Bạn nhận thông báo "Đã tạo dự án ... thành công!". Dự án mới có sẵn một màn hình khởi động tên `Main` và bạn là chủ dự án với quyền quản trị.

Nếu lưu dự án xong mà tải ảnh thất bại, hộp thoại vẫn mở để bạn bấm lưu lại; dự án sẽ không bị tạo trùng.

## Nhập dự án từ gói ZIP

Dùng khi bạn có gói dự án đã xuất từ FineDesign (xem [Bản phát hành](guide:releases)). Nút **Nhập dự án** nằm cạnh nút **Tạo dự án**.

1. Bấm **Nhập dự án**.
2. Ở **Gói dự án (.zip)**, chọn tệp rồi bấm **Kiểm tra gói**. Bước này chỉ đọc gói, chưa ghi dữ liệu nào.
3. Xem mục **Thông tin gói**: phiên bản nguồn, thời điểm build, Runtime, nội dung (số màn hình, component, tài nguyên, tag, mã tuỳ chỉnh) và ngôn ngữ.
4. Đặt **Tên dự án mới** và, nếu muốn, **Mã dự án** (để trống để tự tạo).
5. Ở **Ánh xạ kết nối**, với mỗi kết nối trong gói chọn **Tạo kết nối mới trong project** hoặc **Để chưa cấu hình**. Tag của kết nối chưa cấu hình sẽ không được tạo, binding tới chúng phải làm lại.
6. Đọc mục **Cảnh báo** (nếu có), rồi bấm **Nhập dự án**.
7. Khi xong, bấm **Mở dự án** hoặc **Đóng**.

> [!WARNING]
> Thông tin xác thực (tài khoản, mật khẩu của kết nối) không nằm trong gói. Sau khi nhập, hãy cấu hình lại endpoint và thông tin đăng nhập của từng kết nối, xem [Tổng quan kết nối và tag](guide:connections-overview).

Dự án nhập vào ở trạng thái dừng và chưa xuất bản. Bạn cần xuất bản để build bằng Runtime của hệ thống này, xem [Xuất bản và chạy Runtime](guide:publish-runtime).

## Sửa, bắt đầu/dừng, lưu trữ và xoá

Các thao tác này dành cho người có quyền quản trị (ADMIN) trên dự án đó. Ở dạng bảng, bấm nút ba chấm ở cột **Thao tác**; ở dạng lưới dùng các nút ở chân thẻ.

| Thao tác | Tác dụng |
| --- | --- |
| **Chỉnh sửa** | Mở hộp **Chỉnh sửa dự án** để đổi tên, biểu tượng, mô tả; bấm **Cập nhật** để lưu |
| **Quản lý thành viên** | Mở danh sách thành viên, xem [Thêm thành viên vào dự án](guide:project-members) |
| **Bắt đầu** / **Dừng** | Bật hoặc tạm ngưng việc thu thập dữ liệu và giám sát thời gian thực của dự án (có hộp xác nhận) |
| **Mở bản xuất bản** | Mở ứng dụng Runtime; chỉ hiện khi dự án đã xuất bản |
| **Xuất bản** | Chụp trạng thái hiện tại thành phiên bản mới |
| **Phiên bản** | Xem danh sách phiên bản đã xuất bản |
| **Lưu trữ** / **Khôi phục** | Chuyển dự án vào tab **Lưu trữ** hoặc đưa lại danh sách chính |
| **Xóa** | Xoá vĩnh viễn dự án |

### Lưu trữ

Dự án được lưu trữ chỉ bị ẩn khỏi danh sách chính. Nó vẫn chạy, vẫn mở và xuất bản được bình thường. Để đưa lại, vào tab **Lưu trữ**, mở menu của dự án và chọn **Khôi phục**.

### Xoá

Hộp **Xóa dự án** cảnh báo toàn bộ màn hình, widget, tag và cấu hình liên quan bị xoá vĩnh viễn, không khôi phục được. Nếu chỉ muốn ẩn dự án khỏi danh sách, hãy dùng **Lưu trữ**.

## Màn hình trong dự án

Bạn không cần trang riêng để quản lý màn hình. Đường dẫn "quản lý màn hình" cũ và trang chi tiết dự án đều chuyển thẳng vào trình thiết kế. Thêm, đổi tên và sắp xếp màn hình được thực hiện ngay trong trình thiết kế, xem [Màn hình, master, popup và điều hướng](guide:screens-navigation).

## Sự cố thường gặp

- **Không thấy nút Tạo dự án hoặc Nhập dự án**: tài khoản chưa có quyền tạo dự án. Nhờ quản trị viên cấp quyền.
- **Không thấy menu thao tác trên một dự án**: bạn không phải quản trị của dự án đó. Nhờ chủ dự án thêm bạn với quyền quản trị.
- **Không thể mở dự án**: trang hiện "Không thể mở dự án" kèm lý do; bấm **Quay lại danh sách dự án** rồi thử lại.
