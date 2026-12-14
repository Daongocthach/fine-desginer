Bài này hướng dẫn xem nhật ký hoạt động của hệ thống: ai đăng nhập, ghi giá trị tag, xuất bản dự án, bắt đầu/dừng dự án hay xác nhận báo động và vào lúc nào.

## Mở nhật ký

Trang nhật ký chỉ mở được với tài khoản có quyền **Quản lý người dùng** (mặc định là quản trị viên). Trang hiện chưa có mục trên thanh điều hướng, nên bạn mở trực tiếp bằng đường dẫn:

```
/audit-logs
```

Thêm đường dẫn này vào sau địa chỉ bạn vẫn dùng để truy cập FineDesign (địa chỉ có trong **Cài đặt → Kết nối & Tích hợp → Đường dẫn kết nối**). Tiêu đề trang là **Nhật ký kiểm toán hệ thống**.

Tài khoản không đủ quyền sẽ không vào được trang này.

## Đọc bảng nhật ký

Mỗi dòng là một sự kiện, sắp xếp từ mới đến cũ:

| Cột | Ý nghĩa |
| --- | --- |
| **Thời gian** | Thời điểm xảy ra sự kiện, theo giờ của trình duyệt |
| **Người dùng** | Tên đăng nhập hoặc tên người thực hiện (vẫn được giữ nếu tài khoản sau đó bị xoá) |
| **Thao tác** | Loại sự kiện (xem bảng dưới); đăng nhập sai hiện huy hiệu màu đỏ |
| **Đối tượng** | Đối tượng bị tác động, ví dụ tên người dùng hoặc địa chỉ tag; rê chuột để xem đầy đủ |
| **Chi tiết** | Thông tin kèm theo. Với **Ghi biến**: địa chỉ, giá trị ghi, trạng thái và nơi gửi lệnh |
| **IP** | Địa chỉ IP của máy gửi yêu cầu |

Các thao tác được nhận diện bằng tên tiếng Việt trong bộ lọc:

| Thao tác | Khi nào ghi |
| --- | --- |
| **Ghi biến** | Có người hoặc màn hình ghi giá trị xuống tag |
| **Đăng nhập** / **Đăng nhập sai** / **Đăng ký** | Hoạt động đăng nhập, đăng nhập thất bại, tạo tài khoản |
| **Xuất bản** / **Kích hoạt bản phát hành** | Xuất bản phiên bản mới hoặc chuyển Runtime sang phiên bản khác |
| **Chạy / dừng** | Bắt đầu hoặc dừng dự án |
| **Xác nhận báo động** | Người vận hành xác nhận một báo động |
| **Cấu hình báo động** | Thay đổi cấu hình báo động và lịch sử của tag |

Một số sự kiện khác (ví dụ tạo/thu hồi token truy cập, xoá phiên bản, thao tác MCP) cũng được ghi và hiện bằng mã sự kiện gốc.

## Lọc và xem thêm

1. Ở ô **Hiển thị** phía trên bảng, chọn loại sự kiện: **Mọi thao tác**, **Ghi biến**, **Đăng nhập**, **Xuất bản**, **Chạy / dừng**, **Xác nhận báo động** hoặc **Cấu hình báo động & lịch sử**.
2. Bấm **Làm mới** ở góc trên để tải lại danh sách mới nhất.
3. Mỗi lần tải được 100 dòng. Kéo xuống cuối và bấm **Tải thêm** để xem các sự kiện cũ hơn.

Nếu không có kết quả, bảng hiện "Không tìm thấy bản ghi nhật ký phù hợp".

## Lưu ý

> [!NOTE]
> Nhật ký chỉ ghi lại, không sửa được từ giao diện. Việc ghi nhật ký không làm thao tác gốc thất bại: nếu một dòng không ghi được, hệ thống chỉ cảnh báo trong log máy chủ.

- Nhật ký là của toàn hệ thống. Trang này không có bộ lọc theo dự án hay theo ngày; muốn tìm sự kiện cũ hơn, dùng **Tải thêm**.
- Để biết ai có quyền xem nhật ký, xem [Người dùng và vai trò](guide:users-roles).
