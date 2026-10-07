# Kết nối database ngoài của dự án

Trang `/projects/:projectId/database` quản lý PostgreSQL, MySQL và SQL Server ngoài. Đây là cấu hình kết nối và test connectivity; chưa phải query editor, nguồn binding tag hay historian. Không nhầm với PostgreSQL của chính app hoặc datasource OPC UA công nghiệp.

## Phạm vi và quyền

Mỗi kết nối thuộc một project. Tên có khóa chuẩn hóa NFKC + trim + lowercase để chống trùng trong project. Đọc cần VIEW; tạo/sửa/xóa/test cần ADMIN. Frontend route còn yêu cầu quyền mở Designer.

| Method/path sau `/api/projects/:projectId/database-connections` | Ý nghĩa                       |
| --------------------------------------------------------------- | ----------------------------- |
| `GET /`                                                         | Danh sách theo query DTO      |
| `GET /:connectionId`                                            | Chi tiết không chứa mật khẩu  |
| `POST /`                                                        | Tạo                           |
| `PATCH /:connectionId`                                          | Sửa                           |
| `DELETE /:connectionId`                                         | Xóa cấu hình kết nối          |
| `POST /test`                                                    | Test cấu hình chưa lưu        |
| `POST /:connectionId/test`                                      | Test bản đã lưu hoặc override |

Test endpoint giới hạn 20 request/phút qua UserThrottlerGuard. Test trả kết quả nghiệp vụ; không chỉ nhìn HTTP status để kết luận kết nối thành công.

## Cấu hình

Các field gồm `type` (`POSTGRESQL`, `MYSQL`, `SQL_SERVER`), `host`, `port`, `databaseName`, `username`, password, `tlsEnabled`, `tlsVerifyCertificate`, `connectTimeoutMs`. Port 1–65535; timeout 1000–60000 ms, bội số 1000. Host là host/IP theo validator, không nhập cả connection URL.

Backend cần `DATABASE_CONNECTIONS_ENCRYPTION_KEY`: base64 của đúng 32 byte ngẫu nhiên, có thể tạo bằng `openssl rand -base64 32`. Password lưu bằng AES-256-GCM; API không trả plaintext hoặc encryptedPassword. Khóa phải ổn định và được sao lưu cùng quy trình khôi phục; đổi/mất khóa cần nhập lại password.

Khi sửa mà không gửi password, service giữ password đã lưu theo contract DTO. Không dùng chuỗi mask của UI làm mật khẩu mới.

## Hai cách test bản đã lưu

- Body `{}` hoặc không có override: test config hiện lưu, ghi trạng thái/kết quả nếu configVersion còn khớp.
- Body `{override: {...}}`: test các sửa đổi chưa lưu; cần đủ trường cấu hình kết nối, password có thể bỏ để dùng giá trị đang lưu. Không ghi kết quả vào trạng thái của bản lưu.

Khi field ảnh hưởng kết nối thay đổi, configVersion tăng và kết quả test cũ bị xóa. Một response test cũ không được ghi đè trạng thái của config mới.

Nguồn: [controller](../designer-server/src/modules/database-connections/database-connections.controller.ts), [module backend](../designer-server/src/modules/database-connections), [feature frontend](../designer-web/src/features/database-connections), [Prisma schema](../designer-server/prisma/schema.prisma).
