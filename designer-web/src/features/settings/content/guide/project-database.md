Mỗi dự án có một cơ sở dữ liệu nội bộ riêng (SQLite, tệp `runtime.db`) để lưu dữ liệu của chính dự án. Bạn xem, tạo bảng, sửa dữ liệu, chạy SQL và sao lưu ngay trong Designer, ở tab **Dữ liệu nội bộ**.

> [!NOTE]
> Đây không phải là kết nối tới cơ sở dữ liệu bên ngoài (SQL Server, PostgreSQL…). Để lấy dữ liệu từ CSDL ngoài làm tag, xem [Tag từ cơ sở dữ liệu (SQL)](guide:database-query).

## Mở cơ sở dữ liệu dự án

1. Mở dự án trong Designer.
2. Ở thanh bên trái, chọn tab **Dữ liệu nội bộ**.
3. Panel hiện tên tệp cơ sở dữ liệu, dung lượng, ngày tạo và cây **Bảng** (kèm số dòng của từng bảng).

Cơ sở dữ liệu của mỗi dự án **bắt đầu rỗng**: chưa có bảng nào, và chỉ được tạo khi runtime chạy lần đầu hoặc khi bạn tạo bảng đầu tiên (hiện "Chưa có bảng nào" / "Chưa có dữ liệu – được tạo khi runtime chạy lần đầu"). Nó độc lập với tài khoản hệ thống: xem [Xuất bản và chạy Runtime](guide:publish-runtime).

> [!WARNING]
> Chỉ **quản trị viên dự án** mới thay đổi được phần này. Người khác chỉ thấy ghi chú "Chỉ quản trị dự án mới thay đổi được phần này" và chỉ xem được thông tin cơ bản.

## Tạo bảng và cột

1. Bấm **Tạo bảng** (dấu `+` trên đầu panel).
2. Nhập **Tên bảng**, ví dụ `alarms_log`. Tên dài 1–64 ký tự (chữ, số, `_`), bắt đầu bằng chữ hoặc `_`.
3. Trong **Danh sách cột**, bấm **Thêm cột** và đặt **Tên cột**, **Kiểu dữ liệu**, **NOT NULL**, **Khóa chính (PK)**, **Giá trị mặc định**.
4. Bấm tạo bảng. Báo **Đã tạo bảng …** là xong.

Lưu ý: bảng phải có ít nhất 1 cột, tên cột không trùng, cột `NOT NULL` phải có giá trị mặc định, và tên cột không được kết thúc bằng `_hash`.

Để thêm cột vào bảng có sẵn, bấm chuột phải (hoặc mở menu) ở bảng và chọn **Thêm cột**.

## Xem và sửa dữ liệu

Bấm chuột phải vào một bảng trong cây để mở menu:

| Mục menu | Việc làm |
|---|---|
| **Xem 100 dòng đầu** / **Xem tất cả dòng** / **Đếm số dòng** | Mở Query Tool và chạy ngay truy vấn tương ứng |
| **Tạo script** | Sinh sẵn câu lệnh `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `CREATE TABLE` để bạn chỉnh và chạy |
| **Sửa dữ liệu** | Mở bảng để **Thêm dòng**, **Sửa dòng**, **Xoá dòng** (đặt **NULL** cho ô được) |
| **Thêm cột**, **Đổi tên bảng** | Sinh sẵn script thay đổi cấu trúc |
| **Sao chép tên** | Chép tên bảng vào bộ nhớ tạm |
| **Xóa toàn bộ dữ liệu** | Xoá hết dòng, giữ cấu trúc bảng |
| **Xóa bảng** | Xoá bảng và dữ liệu; phải gõ đúng tên bảng để xác nhận |

Bảng không có `rowid` chỉ xem được, dữ liệu kiểu BLOB cũng chỉ xem.

## Query Tool (chạy SQL)

Bấm **Mở Query Tool** (biểu tượng terminal trên đầu panel) để mở cửa sổ **Query Tool — runtime.db**.

1. Nhập câu lệnh SQL.
2. Bấm **Chạy** hoặc `Ctrl+Enter`. Có thể chạy nhiều câu lệnh một lần.
3. Xem kết quả ở các tab **Kết quả**, thông báo ở tab **Thông báo**. Có thể chọn **Giới hạn dòng**, và **Tải CSV** để lưu kết quả.
4. Các truy vấn cũ nằm trong **Lịch sử truy vấn**.

> [!WARNING]
> Câu lệnh có `DROP`, `DELETE`, `UPDATE` hoặc `ALTER` sẽ hiện hộp **Xác nhận thực thi câu lệnh**. Hãy đọc kỹ trước khi chọn **Tiếp tục thực thi**: dữ liệu bị xoá không hoàn tác được.

Query Tool từ chối một số lệnh không an toàn (ví dụ `ATTACH`, `DETACH`, `VACUUM`, lệnh giao dịch `BEGIN`/`COMMIT`, `PRAGMA` ghi, `load_extension`).

## Sao lưu và xoá cơ sở dữ liệu

- **Sao lưu / tải về**: rê chuột vào dòng tệp cơ sở dữ liệu, bấm **Tải về**. FineDesign tạo một bản sao lưu rồi tải file về máy. Cũng có thể dùng **Tạo bản sao lưu** trong menu chuột phải.
- **Xoá database**: biểu tượng thùng rác (chỉ quản trị viên). `runtime.db` cùng mọi bảng và dữ liệu bị xoá vĩnh viễn; các bản sao lưu vẫn được giữ lại.
- Bấm **Làm mới** để tải lại danh sách bảng khi có thay đổi từ nơi khác.

## Sự cố thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| Không thấy nút **Tạo bảng** / **Mở Query Tool** | Bạn không phải quản trị viên của dự án. |
| **Tên phải từ 1–64 ký tự …** | Đặt lại tên chỉ gồm chữ, số, `_`; không bắt đầu bằng `sqlite_`. |
| **Cột NOT NULL bắt buộc phải có giá trị mặc định** | Điền **Giá trị mặc định** hoặc bỏ `NOT NULL`. |
| Câu SQL bị từ chối | Dùng các lệnh `SELECT`/`INSERT`/`UPDATE`/`DELETE`/`CREATE`/`ALTER`/`DROP`; tránh lệnh trong danh sách bị chặn ở trên. |
