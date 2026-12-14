Bài này gom các sự cố thường gặp nhất khi dùng FineDesign, kèm thông báo thật trong ứng dụng và cách xử lý nhanh. Mỗi mục có liên kết tới bài chi tiết.

## Không kết nối được PLC hoặc thiết bị

Vào tab **Truyền thông** của dự án, chấm màu cạnh kết nối cho biết tình trạng: xanh **Đã kết nối**, đỏ **Mất kết nối**, xám **Chưa xác định trạng thái**. Xem [Tổng quan kết nối và tag](guide:connections-overview).

Thử các bước sau theo thứ tự:

1. Máy chạy FineDesign (máy chủ) phải ping/đi được tới thiết bị. Địa chỉ phải đúng **từ máy chủ**, không phải từ máy bạn đang dùng.
2. Kiểm tra IP, cổng, tường lửa và việc thiết bị đã bật dịch vụ (OPC UA server, Modbus TCP, MQTT broker).
3. Bấm **Làm mới kết nối**. Với Modbus, bấm **Kiểm tra kết nối** vì Modbus không tự dò.
4. Đối chiếu thông báo lỗi với bảng dưới.

| Thông báo | Nguyên nhân thường gặp | Bài chi tiết |
|---|---|---|
| **Đã tạo kết nối nhưng server chưa phản hồi** | Sai IP/cổng, tường lửa chặn hoặc server OPC UA chưa chạy | [Kết nối OPC UA](guide:opc-ua) |
| **OPC UA endpoint host is not allowed** | IP chưa nằm trong `OPC_UA_ALLOWED_HOSTS` của máy chủ | [Kết nối OPC UA](guide:opc-ua) |
| **Endpoint phải có dạng giao-thức://địa-chỉ.** | Thiếu tiền tố `opc.tcp://` | [Kết nối OPC UA](guide:opc-ua) |
| **Hết thời gian chờ** (Modbus) | Đúng IP nhưng sai **Unit ID** | [Kết nối Modbus](guide:modbus-tcp) |
| **PLC từ chối: Địa chỉ dữ liệu không hợp lệ (02)** | Địa chỉ không tồn tại trên PLC hoặc Offset tính sai | [Kết nối Modbus](guide:modbus-tcp) |
| **Server không được phép kết nối IP này.** | IP chưa nằm trong `MODBUS_ALLOWED_HOSTS` | [Kết nối Modbus](guide:modbus-tcp) |
| **Không kết nối được broker: …** | Sai địa chỉ, cổng hoặc tài khoản MQTT | [Kết nối MQTT](guide:mqtt) |
| **MQTT broker host is not allowed (MQTT_ALLOWED_HOSTS)** | Host chưa nằm trong danh sách cho phép | [Kết nối MQTT](guide:mqtt) |

> [!NOTE]
> Các biến `*_ALLOWED_HOSTS` nằm trong file `.env` của máy chủ. Người quản trị sửa rồi khởi động lại dịch vụ server (xem [Vận hành trên Windows](guide:windows-operations)).

## Tag không có giá trị hoặc chất lượng xấu

Widget gắn tag hiển thị các tình trạng sau khi dữ liệu có vấn đề:

| Hiển thị | Ý nghĩa và cách xử lý |
|---|---|
| **Chưa có giá trị đo từ PLC/thiết bị** | Tag chưa đọc được lần nào. Kiểm tra kết nối và địa chỉ của tag |
| **Chất lượng dữ liệu xấu (Bad Quality)** | Thiết bị trả về chất lượng không tốt. Xem **Chất lượng** trong tooltip của tag ở tab **Biến** |
| **Dữ liệu cũ (quá … giây chưa cập nhật)** | Nguồn đã ngừng gửi dữ liệu mới; kiểm tra kết nối |
| **Chưa có dữ liệu live** | Chưa nhận được giá trị trực tiếp nào |

Các nguyên nhân hay gặp:

1. **Dự án đang chạy mà bạn xem trong Designer.** Designer chỉ đọc giá trị trực tiếp khi dự án **đã dừng**; dừng dự án bằng **Menu dự án** → **Dừng dự án**. Ngược lại Runtime chỉ có dữ liệu khi dự án **ĐANG CHẠY**. Xem [Giả lập và xem trước](guide:simulator-preview).
2. **Chưa bật Mô phỏng** trong Designer. Chọn **Bật dữ liệu mô phỏng** ở menu **Tuỳ chọn & Công cụ**.
3. **Tag lệch kiểu dữ liệu hoặc địa chỉ** (Modbus): giá trị FLOAT32/INT32 sai thì đổi **Thứ tự byte/word** (thường thử **CDAB**).
4. **MQTT**: broker chỉ gửi khi có tin mới nên tag trống tới khi có tin đầu tiên; chất lượng **Không có trường JSON** là sai đường dẫn **Trường JSON**.
5. **Widget không ghi được**: tag chưa bật **Cho phép ghi từ widget**, hoặc nằm ở vùng chỉ đọc. Xem [Nút bấm và điều khiển nhập liệu](guide:controls).

Xem thêm [Biến nội bộ, xem và ép giá trị tag](guide:variables-tags) và [Gắn dữ liệu cho widget](guide:data-binding).

## Kết nối MCP báo 401

Khi công cụ như Claude Code hay Cursor kết nối tới FineDesign qua MCP:

| Hiện tượng | Cách xử lý |
|---|---|
| `401` **Personal access token required** | Thiếu header `Authorization: Bearer <TOKEN>`, token sai, đã thu hồi hoặc hết hạn. Tạo token mới ở **Cài đặt** → **Token truy cập (MCP)** rồi cấu hình lại |
| `403 Origin not allowed` | Yêu cầu từ trình duyệt ở địa chỉ chưa được máy chủ cho phép (`CORS_ORIGINS`) |
| `404` | Máy chủ đã tắt MCP (`MCP_ENABLED`) |
| Không thấy công cụ sửa | Token đang là **Chỉ đọc**; tạo token **Đọc và ghi** |
| `GET` vào địa chỉ MCP báo `405` | Bình thường: MCP chỉ nhận `POST` |

Chi tiết xem [Kết nối MCP](guide:mcp-connect).

## Xuất bản thất bại hoặc cổng Runtime bị trùng

| Hiện tượng | Cách xử lý |
|---|---|
| Không thấy nút **Xuất bản** | Cần quyền **Quản trị (ADMIN)** của dự án |
| **Không thể xuất bản dự án.** | Dự án chưa có màn hình nào (cần ít nhất một màn hình khởi động), hoặc máy chủ báo lỗi. Thử lại và xem thông báo kèm theo |
| **Build phiên bản … thất bại** | Runtime vẫn chạy bản trước. Xem lỗi trong **Phiên bản đã xuất bản**, sửa rồi xuất bản lại hoặc bấm **Build** |
| **Cổng … đang được sử dụng bởi dự án "…"** | Cổng đã gán cho dự án khác. Chọn cổng khác trong dải |
| **Cổng phải nằm trong dải …–…** | Nhập cổng nằm trong **Dải cổng khả dụng** (bản Windows là `9001–9050`) |
| **Tính năng cổng runtime chưa được bật** | Quản trị viên chưa bật dải cổng; Runtime vẫn mở bằng `/runtime/<mã dự án>` |
| Mở Runtime báo chưa xuất bản | Dự án chưa **Xuất bản** hoặc chưa có phiên bản **Đang chạy** |
| Máy khác trong LAN không mở được Runtime | Mở Firewall cho dải cổng Runtime; dùng IP máy chủ thay cho `localhost` |

Xem [Xuất bản và chạy Runtime](guide:publish-runtime) và [Bản phát hành (Releases)](guide:releases).

## Trợ lý AI không phản hồi

Trợ lý AI đi qua dịch vụ 9Router chạy cùng máy chủ. Mở tab **Trợ lý**, bấm **Cấu hình AI** và xem mục **Kết nối AI** (**AI sẵn sàng** hoặc **Mất kết nối**). Bấm **Kiểm tra lại kết nối AI** sau khi sửa.

| Thông báo | Cách xử lý |
|---|---|
| **Chưa kết nối AI** / **Không kết nối được 9Router** | Dịch vụ `FineDesign-AIRouter` chưa chạy; kiểm tra trong `services.msc` và `AI_BASE_URL` |
| **9Router từ chối xác thực** | `AI_API_KEY` trong `.env` sai hoặc thiếu |
| **Model đang giới hạn lượt gọi** | Đợi một lúc hoặc chọn model khác |
| **9Router phản hồi quá thời gian** | Chia nhỏ yêu cầu, thử lại hoặc đổi model |
| **Không gửi được yêu cầu AI.** | Kiểm tra mạng và kết nối tới máy chủ, thử lại |
| **Trợ lý không gắn dữ liệu** | Bạn chưa gọi tên biến hoặc tên không khớp; ghi đúng tên hoặc dùng `/timtag` |

Chi tiết: [Bảng điều khiển AI (9Router)](guide:ai-router) và [Trò chuyện với AI Agent](guide:ai-agent-chat).

## Trang trống hoặc lỗi sau khi cập nhật

Sau khi FineDesign được cập nhật, tab trình duyệt mở từ trước có thể còn giữ bản cũ. Ứng dụng tự tải lại trang một lần khi phát hiện; nếu vẫn lỗi:

1. Bấm **Thử tải lại** trên màn hình lỗi **Có điều gì đó không ổn**, hoặc nhấn `Ctrl+F5` (`⌘+Shift+R` trên macOS) để tải lại và bỏ qua bộ nhớ đệm (cache).
2. Nếu vẫn trống, đóng hẳn tab rồi mở lại địa chỉ FineDesign. Có thể xoá cache của trình duyệt cho địa chỉ này.
3. Thử trình duyệt khác hoặc cửa sổ ẩn danh để loại trừ tiện ích mở rộng.
4. Với Runtime sau khi xuất bản lại, thông báo **Đã có phiên bản mới của dự án. Tải lại để dùng phiên bản mới.** xuất hiện; bấm **Tải lại**.
5. Nếu thấy **Phiên đăng nhập đã hết hạn**, đăng nhập lại.

Vẫn chưa được? Gửi phản hồi kèm thông tin thiết bị theo [Góp ý và liên hệ hỗ trợ](guide:feedback-support). Các lỗi cài đặt và nâng cấp trên máy chủ Windows xem [Vận hành trên Windows](guide:windows-operations).

## Các lỗi nhỏ khác

| Hiện tượng | Cách xử lý |
|---|---|
| **Không thể kết nối máy chủ** | Mạng của máy bạn hoặc máy chủ FineDesign bị ngắt; kiểm tra địa chỉ truy cập |
| Lưu thiết kế báo **Lưu thất bại** | Mạng chập chờn hoặc hết phiên; kiểm tra rồi nhấn `Ctrl+S` lại |
| Thanh trên hiện **Thay đổi ở nơi khác** | Màn hình đã bị người khác sửa; xem [Cùng chỉnh sửa thời gian thực](guide:realtime-collaboration) |
| Script báo lỗi | Mở **Console** trong trình soạn script; xem [Sự kiện và script](guide:events-scripts) |
