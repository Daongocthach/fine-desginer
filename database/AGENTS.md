# AGENTS.md — FINE Designer Database

Hướng dẫn này áp dụng cho toàn bộ `database/` và bổ sung cho `../AGENTS.md`.

## Vai trò thư mục

`database/` chứa SQL độc lập và tài liệu thiết kế PostgreSQL:

```text
migrations/   migration SQL cấp dự án
seeds/        dữ liệu mẫu
docs/         schema documentation và ERD
README.md     hướng dẫn vận hành
```

Backend runtime sử dụng Prisma schema và migrations ở `../designer-server/prisma/`. Khi thay đổi database, xác định rõ thay đổi thuộc Prisma runtime, bộ SQL độc lập hay cả hai; không để hai mô hình lệch nhau.

## Schema và migration

- Không sửa migration đã được áp dụng. Tạo migration mới, có thứ tự và tên mô tả rõ mục đích.
- Migration phải có kết quả xác định và không phụ thuộc dữ liệu demo ngoài phạm vi đã mô tả.
- Cân nhắc dữ liệu hiện có trước khi thêm `NOT NULL`, unique constraint, foreign key hoặc đổi kiểu cột.
- Ghi rõ chiến lược backfill khi schema mới yêu cầu dữ liệu cho row cũ.
- Kiểm tra cascade/restrict behavior cho quan hệ mới hoặc bị thay đổi.
- Tạo index dựa trên access pattern thực tế; không thêm index trùng hoặc không có mục đích.
- Giữ naming convention hiện có cho table, column, constraint và enum.

## Seed và dữ liệu

- Seed chỉ dành cho local/demo trừ khi có quy trình khác được yêu cầu rõ ràng.
- Không đưa secret hoặc credential production vào seed.
- Seed phải phù hợp schema tương ứng và giữ quan hệ dữ liệu hợp lệ.
- Không chạy seed, truncate, drop hoặc reset trên database chưa xác định chắc chắn là local/test.

## Tài liệu

- Khi thay đổi table, column, relation, enum, constraint hoặc cascade, cập nhật `docs/database-schema.md` và `docs/erd.md` nếu bị ảnh hưởng.
- Cập nhật `README.md` khi lệnh khởi tạo, thứ tự migration hoặc validation query thay đổi.
- Phân biệt rõ trạng thái hiện tại với roadmap/đề xuất tương lai.

## Verification

- Review SQL syntax, thứ tự statement, transaction boundary và failure behavior.
- Xác minh migration trên database local/test phù hợp khi môi trường có sẵn.
- Kiểm tra constraint, foreign key, cascade và seed query bị ảnh hưởng.
- Nếu thay đổi tương ứng với Prisma, chạy `pnpm prisma:generate` và build/test liên quan trong `../designer-server/`.
- Không tuyên bố migration đã chạy thành công nếu chưa thực thi trên database.
