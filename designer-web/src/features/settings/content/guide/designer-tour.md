Bài này giới thiệu bố cục của trình thiết kế (Designer): thanh bên trái, canvas, thanh thuộc tính bên phải, thanh trên cùng và cách thiết kế được lưu. Đọc xong bạn biết mỗi chức năng nằm ở đâu.

Để mở trình thiết kế, vào **Dự án** rồi bấm vào tên một dự án (xem [Tạo và quản lý dự án](guide:projects)).

## Bố cục tổng quan

| Khu vực | Vị trí | Dùng để |
| --- | --- | --- |
| Thanh biểu tượng và bảng bên | Trái | Chọn chức năng của dự án (màn hình, thư viện tiện ích, truyền thông, biến...) |
| Thanh trên cùng | Trên | Xem tên màn hình, trạng thái lưu, người đang online, **Menu dự án** |
| Canvas | Giữa | Vẽ và sắp xếp widget; thanh công cụ nổi và thanh trạng thái nằm ở đây |
| Thanh thuộc tính | Phải | Ba tab **Thiết kế**, **Dữ liệu**, **Lớp** |

Phím tắt `Ctrl+B` ẩn/hiện thanh bên trái, `Ctrl+\` ẩn/hiện thanh thuộc tính, xem [Phím tắt](guide:shortcuts).

## Thanh bên trái

Dải biểu tượng màu ở mép trái là các chức năng của dự án. Rê chuột vào biểu tượng để xem tên. Bấm lại biểu tượng đang mở để thu gọn bảng bên. Logo FineDesign ở đầu dải đưa bạn về danh sách dự án.

| Chức năng | Nội dung |
| --- | --- |
| **Màn hình** | Danh sách màn hình của dự án: tìm, tạo (**Tạo màn hình**), nhân bản, xoá, gom vào nhóm; lọc theo **Trang** / popup |
| **Thư viện tiện ích** | Các widget theo nhóm (Cơ bản, Hình khối, Bố cục, Điều khiển, Hiển thị, Dữ liệu, Công nghiệp...), có ô tìm kiếm |
| **Truyền thông** | Nguồn dữ liệu / kết nối, xem [Tổng quan kết nối và tag](guide:connections-overview) |
| **Quản lý biến** | Tag và biến của dự án, xem [Biến nội bộ, xem và ép giá trị tag](guide:variables-tags) |
| **Cơ sở dữ liệu** | Kết nối cơ sở dữ liệu, xem [Tag từ cơ sở dữ liệu (SQL)](guide:database-query) |
| **REST API** | Lệnh gọi HTTP đã lưu thành hàm, xem [HTTP API và REST API](guide:http-rest-api) |
| **Code** | Mã tập lệnh và logic của dự án, xem [Sự kiện và script](guide:events-scripts) |
| **Trợ lý AI** | Trò chuyện với AI để thiết kế, xem [Trò chuyện với AI Agent](guide:ai-agent-chat) |
| **Ngôn ngữ dự án** | Danh sách ngôn ngữ của dự án; biểu tượng bảng mở **Bảng ngôn ngữ** (từ điển bản dịch), xem [Đa ngôn ngữ cho dự án](guide:project-languages) |
| **Dữ liệu nội bộ** | Mở hộp cơ sở dữ liệu SQLite và bản sao lưu của dự án, xem [Cơ sở dữ liệu dự án](guide:project-database) |
| **Cài đặt dự án** | Nằm ở cuối dải biểu tượng: cài đặt chung của dự án |

### Thêm widget vào canvas

1. Mở **Thư viện tiện ích**.
2. Gõ tên vào ô **Tìm kiếm tiện ích** hoặc mở từng nhóm.
3. Kéo widget vào canvas, hoặc bấm vào widget để chèn vào giữa vùng đang xem.

Chi tiết xem [Thêm và sắp xếp widget](guide:widgets-basics).

## Canvas

Canvas là màn hình bạn đang thiết kế. Kích thước màn hình (ví dụ 1920 × 1080) hiện ở góc trái của thanh trạng thái bên dưới.

### Thanh công cụ nổi

Thanh nổi nằm phía dưới canvas, gồm:

- **Công cụ chọn** (phím `V`): chọn và kéo vùng chọn.
- **Công cụ kéo canvas** (phím `H` hoặc giữ `Space`): nắm và kéo canvas.
- **Vừa với màn hình** (`Shift+1`).
- **Phím tắt**: mở danh sách phím tắt (cũng bấm `?`).
- **Hoàn tác** / **Làm lại**.
- **Ngôn ngữ thiết kế**: chỉ hiện khi dự án có ngôn ngữ; chọn ngôn ngữ bạn đang chỉnh nội dung. Ngôn ngữ mặc định được ghi chú.

### Thanh trạng thái

Dưới cùng canvas:

- Kích thước màn hình.
- Công tắc **Hiện lưới nền** và **Thước** (thước đo hiện ở máy tính).
- Khi bật dữ liệu mô phỏng và có tag bị ép giá trị, một nút báo số tag đang ép; bấm để thả hết.
- Bộ chỉnh thu phóng: nút **Thu nhỏ**, tỷ lệ phần trăm (bấm để chọn các mức có sẵn hoặc **Vừa với màn hình**), nút **Phóng to**.

## Thanh thuộc tính bên phải

Bấm biểu tượng bảng ở cuối thanh trên cùng (**Mở thanh thuộc tính** / **Thu gọn thanh thuộc tính**) để mở hoặc đóng.

- **Thiết kế**: vị trí, kích thước, màu, nội dung chữ và các thuộc tính riêng của widget đang chọn. Khi chọn nhiều widget có bảng thuộc tính chung.
- **Dữ liệu**: liên kết biến, sự kiện/hành động của widget, xem [Gắn dữ liệu cho widget](guide:data-binding). Tab này ẩn khi widget đang chọn là bảng tag.
- **Lớp**: cây lớp của màn hình.

### Tab Lớp

- Ô **Tìm kiếm lớp...** lọc theo tên.
- Mỗi hàng widget có thể **Ẩn widget** / **Hiện widget** và **Khóa widget** / **Mở khóa widget**.
- Kéo thả để đổi thứ tự lớp hoặc đưa widget vào trong nhóm.
- Bấm đúp (hoặc `F2`) vào tên để đổi tên.

## Thanh trên cùng và Menu dự án

Bên trái là tên màn hình đang mở, bên dưới là tên dự án (bấm để về danh sách dự án). Chấm màu trên biểu tượng màn hình cho biết trạng thái lưu (xem phần dưới).

Bên phải:

- Cụm avatar những người đang mở dự án, tooltip "N người đang online". Xem [Cùng chỉnh sửa thời gian thực](guide:realtime-collaboration).
- Nút ngôn ngữ giao diện và sáng/tối (từ cỡ màn hình tablet trở lên).
- **Menu dự án** (biểu tượng ba gạch):
  - **Bật dữ liệu mô phỏng** / **Tắt dữ liệu mô phỏng**, xem [Giả lập và xem trước](guide:simulator-preview).
  - **Xem trước**: mở màn hình hiện tại ở chế độ chạy thử (tự lưu trước khi mở).
  - **Khởi động dự án** / **Dừng dự án** (cần quyền quản trị dự án).
  - **Xuất phiên bản mới** (cần quyền xuất bản), xem [Xuất bản và chạy Runtime](guide:publish-runtime).
  - **Xem dự án**: mở Runtime ở tab mới, chỉ bật khi dự án đã xuất bản.
  - **Xem các phiên bản**, xem [Bản phát hành](guide:releases).

## Lưu thiết kế

FineDesign lưu tự động. Bạn không cần bấm lưu.

1. Sau mỗi thay đổi, hệ thống chờ khoảng 1 giây rồi lưu. Nếu bạn đang kéo thả, nó đợi thao tác xong.
2. Trạng thái hiện trong tooltip của biểu tượng màn hình trên thanh trên cùng: **Đang lưu…**, **Đã lưu**, **Lưu thất bại**, **Thay đổi ở nơi khác** hoặc **Chỉ xem, không lưu thay đổi**.
3. Muốn lưu ngay, nhấn `Ctrl+S` (`⌘S` trên macOS).

> [!NOTE]
> Nếu lưu thất bại, hệ thống báo lỗi và tự thử lại khoảng 5 giây một lần. Khi rời trang lúc còn thay đổi chưa lưu, FineDesign lưu nốt trước; chỉ hỏi **Thay đổi chưa được lưu** (**Ở lại** / **Vẫn rời trang**) khi không lưu được.

> [!WARNING]
> Nếu màn hình đã được thay đổi ở nơi khác (tab khác hoặc người dùng khác), bạn nhận thông báo "Màn hình đã được thay đổi ở nơi khác". Bản của bạn khi đó không được lưu để không ghi đè thay đổi mới hơn. Bấm **Tải bản mới nhất** để tiếp tục (các chỉnh sửa chưa lưu trong bản cũ sẽ bị bỏ).

Người chỉ có quyền xem dự án mở được trình thiết kế (nếu vai trò có quyền **Truy cập Designer**) nhưng thay đổi không được lưu.

## Dùng trên điện thoại

Trên màn hình nhỏ, các bảng mở ở khung kéo phía dưới và thanh tab dưới cùng gồm **Màn hình**, **Thêm** (thư viện tiện ích), **Thuộc tính**, **Lớp** và **Khác** (các chức năng còn lại như truyền thông, biến, code). Bấm lại tab đang mở để đóng khung. Chấm xanh trên **Thuộc tính** cho biết đang chọn một widget. Các mục ngôn ngữ, giao diện nằm trong **Menu dự án**.
