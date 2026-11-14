# Danh sách xưởng và project của SCADA_MONITOR

Main dùng widget native: REPEATER lặp các dòng sidebar, BUTTON mở nhánh,
Screen `type='POPUP'` chứa INPUT nhập dữ liệu và được mở bằng action `OPEN_POPUP`;
HTML ở chế độ `source: url` hiển thị runtime.
Script `factory-directory.js` lưu trong Code của dự án; không phải source React.

## Database của dự án

Hai bảng nằm trong `runtime.db` riêng của dự án, không phải bảng projects của
database Designer PostgreSQL:

| Bảng | Cột |
| --- | --- |
| workshops | id, name, created_at, updated_at |
| projects | id, workshop_id, name, description, runtime_url, created_at, updated_at |

ID là UUID. `projects.workshop_id` tham chiếu `workshops.id`, không cho xóa xưởng
còn project con. Tên xưởng không trùng; tên project không trùng trong cùng xưởng.
Ngày lưu theo UTC ISO 8601; trigger cập nhật `updated_at` khi sửa các trường dữ liệu.
Không tự tạo bảng cho dự án khác. `ProjectDirectoryService.initialize` là bước
khởi tạo tường minh và chỉ thêm bảng/index/trigger, không xóa dữ liệu có sẵn.

## Các API được lưu trong dự án

Script gọi `ctx.api` qua cơ chế API function có sẵn:

| Tên | config.projectDirectoryOperation | vars |
| --- | --- | --- |
| Directory_List | list | không có |
| Directory_CreateWorkshop | createWorkshop | name |
| Directory_CreateProject | createProject | workshopId, name, description, runtimeUrl |

API phải là datasource HTTP_API được lưu trong đúng dự án; marker cấu hình trên
chọn thao tác SQLite cố định thay cho request HTTP. Client không được gửi SQL,
tên bảng hoặc ghi đè thao tác. Query dùng tham số; URL chỉ nhận HTTP(S) không chứa
username/password. Các API không có marker vẫn chạy HTTP như trước.

Preview dùng endpoint Designer có xác thực và kiểm tra quyền dự án hiện có.
Runtime dùng endpoint API function của dự án đã publish, theo mô hình runtime công
khai hiện tại. Lưu API tạo dữ liệu là cấp khả năng tạo dữ liệu cho runtime đó;
ẩn nút hoặc kiểm tra vai trò bằng script không phải kiểm soát quyền trên server.
Không có API xóa hoặc sửa bản ghi trong phiên bản này.

## Sử dụng

- `+` cạnh Factories mở popup thêm xưởng.
- `+` cạnh tên xưởng mở popup thêm project thuộc xưởng đó.
- Bấm tên xưởng để thu/mở các project con.
- Bấm project để mở runtime_url trong iframe bên phải; Dashboard trở về overview.
- Menu tải lại sau khi lưu và mỗi 5 giây. Ngày tạo/ngày sửa lưu trong DB, không
  chiếm chỗ trong menu trái.

Website đích phải cho phép iframe. Việc sửa Main không tự publish hoặc cập nhật
release runtime đang phục vụ; cần quy trình publish riêng khi được yêu cầu.
