# Kết nối database ngoài của dự án

Trang `/projects/:projectId/database` quản lý PostgreSQL, MySQL và SQL Server ngoài. Kết nối được dùng cho widget DATA_TABLE (truy vấn `SELECT` chỉ đọc, ở designer và runtime) và Trợ lý thiết kế (`read_database_schema`, `set_data_table`); chưa phải nguồn binding tag hay historian. Không nhầm với PostgreSQL của chính app hoặc datasource OPC UA công nghiệp.

## Phạm vi và quyền

Mỗi kết nối thuộc một project. Tên có khóa chuẩn hóa NFKC + trim + lowercase để chống trùng trong project. Đọc cần VIEW; xem schema và chạy truy vấn cần EDIT; tạo/sửa/xóa/test/liệt kê database cần ADMIN. Frontend route còn yêu cầu quyền mở Designer.

| Method/path sau `/api/projects/:projectId/database-connections` | Ý nghĩa                       |
| --------------------------------------------------------------- | ----------------------------- |
| `GET /`                                                         | Danh sách theo query DTO      |
| `GET /:connectionId`                                            | Chi tiết không chứa mật khẩu  |
| `POST /`                                                        | Tạo                           |
| `PATCH /:connectionId`                                          | Sửa                           |
| `DELETE /:connectionId`                                         | Xóa cấu hình kết nối          |
| `POST /test`                                                    | Test cấu hình chưa lưu        |
| `POST /:connectionId/test`                                      | Test bản đã lưu hoặc override |
| `POST /databases`, `POST /:connectionId/databases`              | Liệt kê database của cấu hình chưa lưu / đã lưu |
| `GET /:connectionId/schema`                                     | Bảng, view, cột (lỗi trả 200 với `success: false`) |
| `POST /:connectionId/query`                                     | Chạy một câu `SELECT`/`WITH` chỉ đọc |

Test và liệt kê database giới hạn 20 request/phút, schema 30, query 120 (UserThrottlerGuard). Query chạy trong transaction chỉ đọc: một câu, tối đa 10.000 ký tự, timeout 5 giây, `maxRows` mặc định 100 (tối đa 500), tối đa 16 truy vấn đồng thời (3 mỗi kết nối). Runtime đọc dữ liệu bảng qua `GET /api/runtime/:projectId/data-tables/:widgetId`, chỉ với câu SQL đã lưu trong release. Test trả kết quả nghiệp vụ; không chỉ nhìn HTTP status để kết luận kết nối thành công.

## Cấu hình

Các field gồm `type` (`POSTGRESQL`, `MYSQL`, `SQL_SERVER`), `host`, `port`, `databaseName`, `username`, password, `tlsEnabled`, `tlsVerifyCertificate`, `connectTimeoutMs`. Port 1–65535; timeout 1000–60000 ms, bội số 1000. Host là hostname, IPv4 hoặc IPv6, không nhập cả connection URL. Mặc định timeout 10000 ms, TLS tắt, khi bật TLS thì kiểm tra chứng chỉ.

Backend cần `DATABASE_CONNECTIONS_ENCRYPTION_KEY`: base64 của đúng 32 byte ngẫu nhiên, có thể tạo bằng `openssl rand -base64 32`. Password lưu bằng AES-256-GCM; API không trả plaintext hoặc encryptedPassword. Khóa phải ổn định và được sao lưu cùng quy trình khôi phục; đổi/mất khóa cần nhập lại password.

Khi sửa mà không gửi password, service giữ password đã lưu theo contract DTO. Không dùng chuỗi mask của UI làm mật khẩu mới.

## Hai cách test bản đã lưu

- Body `{}` hoặc không có override: test config hiện lưu, ghi trạng thái/kết quả nếu configVersion còn khớp.
- Body `{override: {...}}`: test các sửa đổi chưa lưu; cần đủ trường cấu hình kết nối, password có thể bỏ để dùng giá trị đang lưu. Không ghi kết quả vào trạng thái của bản lưu.

Khi field ảnh hưởng kết nối thay đổi, configVersion tăng và kết quả test cũ bị xóa. Một response test cũ không được ghi đè trạng thái của config mới.

Nguồn: [controller](../designer-server/src/modules/database-connections/database-connections.controller.ts), [module backend](../designer-server/src/modules/database-connections), [feature frontend](../designer-web/src/features/database-connections), [Prisma schema](../designer-server/prisma/schema.prisma).
