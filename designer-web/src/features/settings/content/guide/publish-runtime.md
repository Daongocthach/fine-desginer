**Xuất bản** chốt thiết kế hiện tại của dự án thành một phiên bản và dựng bộ **Runtime**: ứng dụng dành cho người vận hành, chạy trên một địa chỉ riêng mà không cần mở Designer. Bài này hướng dẫn xuất bản, mở Runtime từ máy khác và các lưu ý.

## Xuất bản một phiên bản

Bạn có thể xuất bản từ hai nơi:

- **Trang danh sách dự án**: bấm menu thao tác của dự án, chọn **Xuất bản**.
- **Trong Designer**: bấm **Menu dự án** ở thanh trên, chọn **Xuất phiên bản mới** (mục này chỉ hiện khi bạn có quyền xuất bản; đang **Đang lưu…** thì tạm bị khoá).

Các bước:

1. Mở hộp **Xuất bản phiên bản mới**. Hộp nhắc rằng thao tác chụp trạng thái hiện tại của dự án thành phiên bản mới; chỉnh sửa sau đó không ảnh hưởng Runtime cho đến lần xuất bản tiếp theo.
2. Bấm **Xuất bản**.
3. Theo dõi tiến trình: **Đang chờ build…** rồi **Đang build bộ Runtime…**.
4. Khi xong sẽ báo "Phiên bản … đã sẵn sàng và đang được runtime phục vụ".

> [!TIP]
> Bấm **Chạy nền** để đóng hộp trong lúc build; build vẫn tiếp tục và bạn nhận thông báo khi xong.

> [!NOTE]
> Bản Runtime đang chạy vẫn được phục vụ cho tới khi bản build mới sẵn sàng, nên người vận hành không bị gián đoạn. Nếu build lỗi (**Lỗi**), Runtime tiếp tục phục vụ phiên bản trước. Xem danh sách phiên bản ở [Bản phát hành (Releases)](guide:releases).

## Địa chỉ Runtime và cổng

Trong hộp xuất bản (và cả hộp **Phiên bản đã xuất bản**) có mục **Địa chỉ Runtime**:

| Thành phần | Công dụng |
|---|---|
| **Đường dẫn hiện tại** | Link Runtime của dự án. Bấm **Sao chép** hoặc **Mở Runtime trong tab mới**. |
| **Cổng runtime** | Mỗi dự án có thể có một cổng riêng, nhập số trong dải cho phép rồi bấm **Lưu**. |
| **Bỏ gán** | Gỡ cổng riêng; link quay về dạng `/runtime/<mã dự án>` trên địa chỉ FineDesign. |

Dòng **Dải cổng khả dụng** cho biết khoảng cổng được phép (bản cài trên Windows là `9001–9050`). Mục nhập cổng chỉ hiện khi quản trị viên đã bật dải cổng. Nếu cổng đã bị dự án khác dùng hoặc nằm ngoài dải, hệ thống báo lỗi và không lưu.

Khi dự án có cổng, link có dạng `http://<máy>:<cổng>/`. Sau khi dự án đã xuất bản, mục **Mở bản xuất bản** ở menu thao tác của dự án mở đúng link này.

## Mở Runtime từ máy khác trong LAN

Link Runtime dùng tên máy/địa chỉ mà bạn đang mở FineDesign. Vì vậy:

1. Trên máy khác, mở FineDesign bằng IP máy chủ: `http://<IP-máy-chủ>:18080`, vào dự án, sao chép link trong **Địa chỉ Runtime**. Link sẽ có dạng `http://<IP-máy-chủ>:<cổng>/`.
2. Hoặc tự ghép: IP máy chủ + cổng đã gán, ví dụ `http://192.168.1.10:9001/`. Có thể tạo shortcut/bookmark này cho màn hình điều khiển.

> [!WARNING]
> Nếu máy khác không mở được Runtime, kiểm tra Firewall của máy chủ có cho phép dải cổng `9001–9050` và dự án đã **Xuất bản** chưa. Xem [Vận hành trên Windows](guide:windows-operations).

## Runtime không có đăng nhập và phân quyền

- Runtime **không có tài khoản, vai trò hay đăng nhập riêng**. Ai mở được địa chỉ Runtime đều dùng được, kể cả điều khiển widget ghi giá trị xuống thiết bị.
- Tài khoản và vai trò của FineDesign (xem [Người dùng và vai trò](guide:users-roles)) chỉ áp dụng cho Designer, không áp vào Runtime.
- Mỗi dự án có cơ sở dữ liệu riêng của Runtime, tạo ra **rỗng**: không có bảng hay dữ liệu dựng sẵn. Xem [Cơ sở dữ liệu dự án](guide:project-database).

Vì không có đăng nhập, hãy chỉ cho phép các máy tin cậy trong mạng nội bộ truy cập vào dải cổng Runtime.

## Dừng và khởi động dự án

Trong Designer, **Menu dự án** có mục **Dừng dự án** / **Khởi động dự án**. Khi dừng, dữ liệu runtime ngừng cập nhật; khi khởi động, chế độ mô phỏng bị tắt (theo thông báo xác nhận trong ứng dụng).

## Sự cố thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| Không thấy mục nhập cổng | Tính năng cổng riêng chưa được bật trên máy chủ; Runtime vẫn mở bằng đường dẫn `/runtime/<mã dự án>`. |
| **Build phiên bản … thất bại** | Runtime vẫn chạy bản trước. Xem thông báo lỗi trong **Phiên bản đã xuất bản**, sửa rồi xuất bản lại hoặc bấm **Build**. |
| Mở link Runtime báo chưa xuất bản | Dự án chưa **Xuất bản** hoặc chưa có phiên bản **Đang chạy**. |
| Runtime không thấy thay đổi mới | Bạn chưa xuất bản lại: chỉnh sửa trong Designer chỉ có hiệu lực ở Runtime sau khi xuất bản phiên bản mới. |
