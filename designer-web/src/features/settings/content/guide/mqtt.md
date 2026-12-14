Bài này hướng dẫn kết nối FineDesign tới một MQTT broker, khai báo tag cho từng topic và đọc giá trị từ payload văn bản hoặc JSON.

## Tạo kết nối MQTT

1. Trong Designer, chọn tab **Truyền thông**.
2. Bấm dấu **+** (**Thêm kết nối**) rồi chọn **MQTT**.
3. Điền thông tin trong hộp thoại **Thêm kết nối MQTT**.
4. Bấm **Tạo kết nối**. FineDesign kiểm tra broker ngay và báo kết quả bằng thông báo.

| Tham số | Ý nghĩa | Ghi chú |
|---|---|---|
| **Tên kết nối** | Tên hiển thị | Tối đa 150 ký tự, không trùng trong dự án. Gợi ý: `MQTT Broker` |
| **Endpoint** | Địa chỉ broker | `mqtt://192.168.1.20:1883`. Cũng nhận `mqtts://` (TLS), `ws://`, `wss://`. Gợi ý: `mqtt://localhost:1883` |
| **Tên đăng nhập**, **Mật khẩu** | Tài khoản broker | Để trống nếu broker không yêu cầu. Khi sửa, để trống mật khẩu sẽ giữ mật khẩu hiện tại |
| **QoS** | Độ tin cậy nhận và ghi | **0 — tối đa một lần** hoặc **1 — ít nhất một lần**. QoS 2 không có |

> [!NOTE]
> Muốn mã hóa TLS, dùng endpoint `mqtts://` hoặc `wss://`. Giao diện không có ô nhập chứng chỉ riêng.

### Cài đặt nâng cao

Mở mục **Cài đặt nâng cao** khi cần:

| Tham số | Ý nghĩa |
|---|---|
| **Client ID** | Để trống để tự sinh. Đặt cố định khi broker phân quyền theo client ID (tối đa 128 ký tự) |
| **Giữ session khi mất kết nối** | Broker giữ đăng ký và tin QoS 1 lúc FINE mất kết nối. Bắt buộc có **Client ID** cố định |
| **Topic Last Will** | Broker gửi tin này khi FINE mất kết nối bất thường. Để trống nếu không dùng; không dùng `+` hoặc `#` |
| **Nội dung** | Nội dung tin Last Will (mặc định `offline`) |
| **Giữ lại tin Last Will (retain)** | Hệ thống kết nối sau vẫn thấy trạng thái offline |

> [!NOTE]
> Máy chủ chỉ nối tới broker có trong `MQTT_ALLOWED_HOSTS` của file `.env`. Danh sách trống thì không kết nối MQTT nào; giá trị `*` cho phép mọi broker.

## Khai báo tag

Bấm vào dòng kết nối MQTT (hoặc **...** → **Quản lý biến**) để mở hộp thoại quản lý. Tại đây có **Kiểm tra kết nối**, **Cài đặt kết nối**, danh sách tag (**Giá trị**, **Chất lượng**) và nút **Thêm tag**.

1. Bấm **Thêm tag**.
2. Nhập **Tên tag**, **Topic** và chọn **Kiểu dữ liệu**.
3. Nếu payload là JSON, nhập **Trường JSON** để lấy một giá trị bên trong.
4. Chọn **Quyền**, đặt **Đơn vị** nếu cần rồi lưu (**Đã thêm tag**).

| Tham số | Ý nghĩa |
|---|---|
| **Topic** | Một topic cụ thể, tối đa 1024 ký tự. **Không dùng `+` hoặc `#`**: mỗi tag đọc đúng một topic |
| **Kiểu dữ liệu** | **Số**, **Đúng/Sai**, **Chuỗi** hoặc **JSON** |
| **Trường JSON** | Tên trường cách nhau bằng dấu chấm, ví dụ `data.temperature` hoặc `values.0`. Để trống nếu payload là giá trị thuần |
| **Quyền** | **Chỉ đọc** hoặc **Đọc và ghi** |
| **Đơn vị** | Tuỳ chọn, tối đa 50 ký tự |

### Cách giải mã payload

- Không có **Trường JSON**: toàn bộ payload là giá trị (tag **JSON** thì được phân tích thành JSON).
- Có **Trường JSON**: payload phải là JSON, hệ thống lấy trường tương ứng. Ví dụ với payload `{"data":{"temperature":25.4}}`, nhập `data.temperature`.
- **Số**: nhận số hoặc chuỗi số. **Đúng/Sai**: nhận `true/false`, `1/0`, `on/off`, `yes/no`. **Chuỗi**: giữ nguyên văn bản.
- Payload lớn hơn 256 KB không được giải mã.

Nếu payload không khớp kiểu hoặc thiếu trường JSON, cột **Chất lượng** báo **Giá trị không hợp lệ** hoặc **Không có trường JSON**.

## Ghi (publish) ra broker

Đặt **Quyền** là **Đọc và ghi** để widget điều khiển gửi giá trị đi:

| Tham số | Ý nghĩa |
|---|---|
| **Topic ghi** | Để trống để ghi vào chính topic đọc |
| **Broker giữ giá trị ghi (retain)** | Broker lưu giá trị ghi cuối để client mới kết nối nhận ngay |

Tin ghi dùng **QoS** của kết nối. Xem thêm [Nút bấm và điều khiển nhập liệu](guide:controls).

## Kết nối lại

Khi mất kết nối, FineDesign tự kết nối lại: chờ 5 giây, sau đó tăng gấp đôi mỗi lần thất bại tới tối đa 60 giây, và đăng ký lại các topic.

## Sự cố thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| **Không kết nối được broker: ...** khi kiểm tra | Sai địa chỉ/cổng, sai tài khoản, hoặc broker không cho client này kết nối. |
| **MQTT broker host is not allowed (MQTT_ALLOWED_HOSTS)** | Nhờ người quản trị thêm host của broker vào `MQTT_ALLOWED_HOSTS`. |
| **Session lâu dài cần Client ID cố định.** | Nhập **Client ID** hoặc tắt **Giữ session khi mất kết nối**. |
| **Tag đọc một topic cụ thể: không dùng + hoặc #** | Tạo mỗi topic một tag. |
| Chất lượng **Không có trường JSON** | Sai đường dẫn **Trường JSON**, kiểm tra tên trường và chữ hoa/thường. |
| Tag chưa có giá trị | Broker chỉ gửi khi có tin mới; nếu thiết bị không publish retain, tag trống tới khi có tin đầu tiên. |
