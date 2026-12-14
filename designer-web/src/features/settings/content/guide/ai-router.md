Trợ lý AI của FineDesign không gọi trực tiếp nhà cung cấp AI mà đi qua **9Router**, một cổng AI chạy cục bộ cùng máy chủ. Bài này giải thích 9Router làm gì và cách kiểm tra khi tính năng AI không phản hồi.

## 9Router là gì

- 9Router là một dịch vụ riêng, chạy cùng FineDesign trên máy chủ. Trên Windows nó là service `FineDesign-AIRouter`, tự khởi động cùng Windows.
- Bảng điều khiển của 9Router mở ở `http://localhost:20128` (trên máy chủ).
- Máy chủ FineDesign gọi 9Router qua địa chỉ `http://127.0.0.1:20128/v1` (giao thức tương thích OpenAI). Khoá API và cấu hình này nằm ở phía máy chủ, không hiện trên trình duyệt.
- Danh sách model trong hộp **AI Design Studio** của Trợ lý lấy từ 9Router.

> [!NOTE]
> Thông tin đăng nhập nhà cung cấp AI chỉ được lưu ở 9Router/máy chủ. FineDesign không đưa chúng ra giao diện web.

## Kiểm tra trạng thái kết nối

1. Mở Designer, vào tab **Trợ lý AI**.
2. Bấm biểu tượng **Cấu hình AI** để mở **AI Design Studio**.
3. Mục **Kết nối AI** hiện **AI sẵn sàng** hoặc **Mất kết nối**. Bấm **Kiểm tra lại kết nối AI** sau khi bạn sửa gì đó.

Nếu máy chủ không gọi được 9Router, FineDesign vẫn hoạt động bình thường, chỉ riêng tính năng AI báo lỗi.

## Cấu hình nhà cung cấp và model

Việc thêm tài khoản nhà cung cấp AI (provider) và quản lý model thực hiện trong bảng điều khiển 9Router.

1. Trên máy chủ, mở trình duyệt vào `http://localhost:20128`.
2. Đăng nhập bảng điều khiển bằng mật khẩu của 9Router.
3. Thêm hoặc kiểm tra provider/model theo giao diện của 9Router (FineDesign không can thiệp phần này).
4. Quay lại Designer, mở **Cấu hình AI** và chọn model ở mục **Model thiết kế** (**Tự động · Khuyên dùng** hoặc model cụ thể).

Người quản trị có thể giới hạn danh sách model hiện trong Trợ lý, chọn model mặc định hoặc độ "suy nghĩ" của model bằng các biến trong file cấu hình máy chủ `.env`:

| Biến | Tác dụng |
|---|---|
| `AI_BASE_URL` | Địa chỉ 9Router (mặc định `http://127.0.0.1:20128/v1`) |
| `AI_API_KEY` | Khoá API để FineDesign gọi 9Router |
| `AI_MODEL` | Model mặc định |
| `AI_MODELS` | Các model được phép hiện trong Trợ lý (mẫu có dấu `*`, cách nhau dấu phẩy); để trống là hiện tất cả |
| `AI_VISION_MODELS` | Model được coi là đọc được ảnh, khi 9Router không báo |
| `AI_REASONING_EFFORT` | Độ sâu suy nghĩ: `none`, `minimal`, `low`, `medium`, `high` |
| `AI_TIMEOUT_MS` | Thời gian chờ mỗi lần gọi (mặc định 120000 ms) |

Trên Windows, file `.env` nằm ở `C:\ProgramData\FineDesign\.env`. Sau khi sửa, khởi động lại service `FineDesign-Server`. Xem [Vận hành trên Windows](guide:windows-operations).

## Xem quota còn lại

Nếu bạn dùng tài khoản Antigravity trong 9Router, Trợ lý có thể hiện mục **Quota còn lại** (có nút **Tải lại quota**). Để hiện được, người quản trị đặt `AI_ROUTER_PASSWORD` (mật khẩu bảng điều khiển 9Router) trong `.env`. Nếu chưa đặt, Trợ lý báo **Chưa xem được quota**; nếu 9Router không có tài khoản Antigravity đang bật, báo **Không có tài khoản Antigravity đang bật trong 9Router**.

## Sự cố thường gặp

| Thông báo / hiện tượng | Nguyên nhân và cách xử lý |
|---|---|
| **Không kết nối được 9Router** | Service chưa chạy. Mở `services.msc`, kiểm tra `FineDesign-AIRouter` ở trạng thái **Running**; kiểm tra `AI_BASE_URL`. |
| **9Router từ chối xác thực** | `AI_API_KEY` trong `.env` sai hoặc thiếu. Tạo/chép lại khoá trong bảng điều khiển 9Router, cập nhật `.env`, khởi động lại `FineDesign-Server`. |
| **9Router trả lỗi …** | Kiểm tra provider và model trong bảng điều khiển 9Router (tài khoản hết hạn, model bị tắt). |
| **Model đang giới hạn lượt gọi** | Đợi một lúc hoặc chọn model khác. |
| **9Router phản hồi quá thời gian** | Yêu cầu quá nặng hoặc provider chậm: thử lại, chia nhỏ yêu cầu, hoặc đổi model. |

Cách dùng Trợ lý: xem [Trò chuyện với AI Agent](guide:ai-agent-chat).
