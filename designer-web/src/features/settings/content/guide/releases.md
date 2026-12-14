Mỗi lần **Xuất bản** tạo ra một phiên bản của dự án. Hộp **Phiên bản đã xuất bản** cho bạn xem lịch sử, quay về phiên bản cũ, build lại, xuất gói và xoá phiên bản không cần nữa.

## Mở danh sách phiên bản

- Trang danh sách dự án: menu thao tác của dự án, chọn **Phiên bản**.
- Trong Designer: **Menu dự án**, chọn **Xem các phiên bản**.

Hộp hiện mục **Địa chỉ Runtime** (xem [Xuất bản và chạy Runtime](guide:publish-runtime)) và bảng các phiên bản với cột **Phiên bản**, **Thời điểm**, **Trạng thái** và nút thao tác `…`. Runtime chỉ phục vụ **một** phiên bản sẵn sàng tại một thời điểm.

> [!NOTE]
> Chỉ quản trị viên dự án mới được kích hoạt, build hoặc xuất gói; người khác chỉ xem được danh sách. Bản nháp chưa xuất bản không nằm trong danh sách và không có trong gói xuất.

## Trạng thái phiên bản

| Trạng thái | Ý nghĩa |
|---|---|
| **Đang chạy** | Phiên bản Runtime đang phục vụ. |
| **Sẵn sàng** | Đã build xong, có thể kích hoạt. |
| **Đang chờ** / **Đang build** | Đang xếp hàng hoặc đang dựng bộ Runtime. |
| **Lỗi** | Build thất bại; lý do hiện ngay dưới trạng thái. Runtime vẫn phục vụ phiên bản trước. |
| **Bản cũ** | Xuất bản trước khi có bước build Runtime. Vẫn chạy được nhưng cần build mới xuất gói được. |

## Quay về phiên bản cũ (kích hoạt)

1. Mở `…` ở dòng phiên bản **Sẵn sàng** muốn dùng, chọn **Kích hoạt**.
2. Xác nhận hộp **Kích hoạt phiên bản …?**. Runtime sẽ phục vụ phiên bản đó.
3. Báo **Runtime đang phục vụ phiên bản …** là xong.

> [!WARNING]
> Các tab Runtime đang mở sẽ được báo có phiên bản mới và **không ghi được giá trị vào thiết bị** cho tới khi tải lại trang. Hãy báo người vận hành tải lại sau khi kích hoạt.

Một phiên bản mới xuất bản mà bị thay bằng phiên bản mới hơn hoặc vừa quay về bản cũ có thể được ghi nhận là "đã build xong nhưng không được kích hoạt": hãy bấm **Kích hoạt** nếu muốn dùng nó.

## Build lại

Với phiên bản **Lỗi** hoặc **Bản cũ**, chọn **Build**. Phiên bản được đưa vào hàng đợi build ("Đã đưa phiên bản … vào hàng đợi build"). Khi xong, trạng thái chuyển thành **Sẵn sàng**.

## Xuất gói phiên bản

Dùng để sao lưu hoặc chuyển dự án sang máy FineDesign khác.

1. Ở dòng phiên bản **Sẵn sàng**, mở `…` và chọn **Xuất gói**.
2. Xác nhận. Trình duyệt tải về một file ZIP chứa bộ Runtime đã build của phiên bản đó và dữ liệu để nhập lại.
3. Trên máy đích, dùng **Nhập dự án** ở trang danh sách dự án để tạo dự án mới từ gói. Dự án nhập vào ở trạng thái dừng và chưa xuất bản; bạn chọn cách ánh xạ kết nối khi nhập.

Gói **không chứa** tài khoản, mật khẩu hay thông tin xác thực kết nối, nên sau khi nhập bạn cần cấu hình lại các kết nối. Nếu chưa có phiên bản sẵn sàng để xuất, hộp báo "Chưa có phiên bản sẵn sàng để xuất gói".

## Xoá phiên bản

Chọn `…` rồi **Xoá**. Phiên bản và file build bị xoá vĩnh viễn, không hoàn tác. Chỉ xoá được phiên bản **không** đang chạy và không đang build.
