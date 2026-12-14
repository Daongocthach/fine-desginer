Bài này hướng dẫn kết nối FineDesign tới cơ sở dữ liệu ngoài (PostgreSQL, MySQL, SQL Server), xem cấu trúc bảng, chạy truy vấn SELECT và dùng ô kết quả làm tag cho widget.

> [!NOTE]
> Đây là kết nối tới database của **nhà máy/hệ thống khác** để đọc dữ liệu. Database riêng của dự án nằm ở bài [Cơ sở dữ liệu dự án](guide:project-database).

## Thêm kết nối database

1. Trong Designer, chọn tab **Database** ở thanh bên trái.
2. Bấm dấu **+** (**Thêm kết nối**).
3. Bước **Thông tin chung**: nhập **Tên kết nối** và chọn **Loại database**. Bấm **Tiếp theo**.
4. Bước **Máy chủ và database**: điền các trường bên dưới. Danh sách database tự tải khi bạn nhập đủ máy chủ, cổng, username và mật khẩu (hoặc bấm **Tải danh sách**); bấm **Nhập tên thủ công** nếu tài khoản không liệt kê được.
5. Bấm **Lưu**.

| Tham số | Ý nghĩa | Ghi chú |
|---|---|---|
| **Tên kết nối** | Tên hiển thị | Tối đa 150 ký tự, không trùng trong dự án |
| **Loại database** | **PostgreSQL**, **MySQL**, **SQL Server** | Cổng mặc định tương ứng: 5432, 3306, 1433 |
| **Máy chủ (host)** | Tên máy hoặc IP | Không kèm giao thức, cổng hay đường dẫn |
| **Cổng** | Cổng dịch vụ | |
| **Tên database** | Database cần đọc | Tối đa 128 ký tự |
| **Username**, **Mật khẩu** | Tài khoản đăng nhập | Chỉ hỗ trợ username/password, không hỗ trợ Windows Integrated Authentication |
| **Sử dụng TLS** | Mã hóa kết nối | Server không hỗ trợ TLS thì kiểm tra thất bại, không tự hạ xuống không mã hóa |
| **Xác minh chứng chỉ máy chủ** | Chỉ nhận chứng chỉ hợp lệ | Tắt để chấp nhận chứng chỉ tự ký (vẫn mã hóa nhưng không chống giả mạo máy chủ) |
| **Thời gian chờ kết nối (giây)** | Trong **Cấu hình nâng cao** | 1–60, mặc định 10 |

Mật khẩu được lưu mã hóa ở máy chủ và không hiện lại. Khi sửa, hộp **Đã lưu mật khẩu** cho phép để trống để giữ mật khẩu cũ; nhưng đổi máy chủ, tài khoản hoặc TLS thì phải nhập lại mật khẩu.

### Kiểm tra kết nối

Mỗi kết nối là một thẻ trong tab **Database**. Bấm biểu tượng phích cắm (**Kiểm tra kết nối ...**) trên thẻ để thử; thẻ hiện **Hoạt động** hoặc **Lỗi**, kèm **Kiểm tra lúc ...**. Biểu tượng bút chì để sửa, thùng rác để xóa.

## Xem bảng và chạy thử câu SELECT

1. Trên thẻ kết nối, mở mục **Bảng và cột**. Hệ thống đọc cấu trúc database (có ô **Tìm bảng hoặc cột** và nút đọc lại).
2. Mở menu thao tác của một bảng, chọn **SELECT 100 dòng**, **SELECT 500 dòng** (chạy ngay) hoặc **Mở câu SELECT để chỉnh sửa**.
3. Hộp thoại **Truy vấn <tên bảng>** hiện kết quả. Chỉ đọc dữ liệu, tối đa 500 dòng. Không có `ORDER BY` thì thứ tự dòng không được đảm bảo.

## Tạo truy vấn để lấy tag

Truy vấn đã lưu là nguồn dữ liệu có chu kỳ cập nhật. Mỗi ô của kết quả có thể trở thành một tag.

1. Ở tab **Database**, cuộn xuống mục **Truy vấn** và bấm **Tạo mới** (mục này hiện khi dự án đã có ít nhất một kết nối database).
2. Nhập **Tên** (ví dụ `furnace`) và câu lệnh **SQL** vào ô bên dưới.
3. Bấm biểu tượng cài đặt bên cạnh ô tên để đặt:
   - **Kết nối**: chọn kết nối database.
   - **Khoá**: cột dùng nhận diện từng dòng, hoặc **Một dòng** nếu truy vấn chỉ trả về một dòng.
   - **Chu kỳ (ms)**: 1000–60000, mặc định 5000.
4. Bấm **Chạy** để xem kết quả, rồi **Lưu**.
5. Muốn xóa, mở cài đặt và bấm **Xóa**; tag và widget gắn với truy vấn bị gỡ theo.

### Gắn ô kết quả thành tag

Tag chỉ tạo qua cửa sổ chọn biến khi bạn gắn dữ liệu cho một widget (xem [Gắn dữ liệu cho widget](guide:data-binding)):

1. Chọn widget, ở mục gán dữ liệu bấm **Chọn biến** để mở hộp **Thêm biến liên kết**.
2. Ở đầu hộp, mục **Truy vấn** liệt kê các truy vấn đã lưu; bấm tên truy vấn để mở.
3. Rê chuột vào ô cần dùng, bấm dấu **+** (**Gắn tag ...**). Tag được tạo và gắn vào widget; ô đã là tag có chấm nhỏ **Đã là tag**.

Với **Khoá** là một cột, mỗi dòng (giá trị khoá) và mỗi cột tạo thành một tag riêng. Với **Một dòng**, chỉ dòng đầu của kết quả dùng được.

## Giới hạn của câu lệnh

- Chỉ chấp nhận **một** câu `SELECT` (hoặc `WITH ... SELECT`). Câu lệnh sửa/xóa dữ liệu bị từ chối.
- Truy vấn chạy ở chế độ chỉ đọc, có giới hạn thời gian và tối đa 500 dòng (**Kết quả vượt quá 500 dòng** khi bị cắt).

## Sự cố thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| **Sai username hoặc mật khẩu** | Nhập lại tài khoản; nhớ nhập lại mật khẩu khi đổi máy chủ/tài khoản/TLS. |
| **Máy chủ từ chối kết nối (kiểm tra cổng và dịch vụ)** | Sai cổng, dịch vụ database chưa chạy, hoặc tường lửa chặn. |
| **Host này không được phép (loopback, link-local hoặc database của hệ thống)** | Không dùng `localhost`, `127.0.0.1` hay địa chỉ link-local; dùng IP thật của máy database. |
| **Database không tồn tại hoặc không được phép truy cập** | Kiểm tra tên database và quyền của tài khoản. |
| **Lỗi TLS (chứng chỉ hoặc cấu hình mã hóa)** | Tắt **Xác minh chứng chỉ máy chủ** nếu dùng chứng chỉ tự ký, hoặc tắt TLS nếu máy chủ không hỗ trợ. |
| **Hết thời gian chờ kết nối** | Tăng **Thời gian chờ kết nối (giây)** hoặc kiểm tra mạng. |
| **Không thể chạy truy vấn** / **The query is not a single read-only SELECT** | Chỉ dùng một câu SELECT, bỏ các từ khóa sửa dữ liệu. |
| **Đang có quá nhiều lần kiểm tra; thử lại sau ít phút** | Đợi một lúc rồi kiểm tra lại. |
| **Máy chủ chưa cấu hình khóa mã hóa cho kết nối database** | Liên hệ người quản trị hệ thống. |
