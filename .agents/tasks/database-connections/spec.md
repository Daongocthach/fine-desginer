# Database Connections — Giai đoạn 1 (spec gốc từ người dùng)

Triển khai hoàn chỉnh giai đoạn 1 của chức năng Database Connections trong FINE Designer: quản lý cấu hình và kiểm tra kết nối database bên ngoài theo từng project.

Hãy thực hiện code, không chỉ đưa ra kế hoạch. Đọc AGENTS.md ở workspace và các package liên quan trước khi sửa. Khảo sát source hiện tại để tái sử dụng conventions, component, API client, auth, phân quyền và cách tổ chức giao diện.

## A. BỐI CẢNH VÀ QUYẾT ĐỊNH KIẾN TRÚC

FINE Designer gồm:
- designer-web: React, TypeScript, Vite, Tailwind CSS, shadcn/ui.
- designer-server: NestJS, Prisma.
- PostgreSQL nội bộ lưu cấu hình ứng dụng.

Thực tế vận hành:
- Mỗi project dưới xưởng có các kết nối riêng.
- Database connection thuộc duy nhất một project.
- Backend dùng chung code adapter, nhưng không chia sẻ cấu hình hoặc credentials giữa các project.
- Database bên ngoài độc lập với PostgreSQL nội bộ của FINE.
- Prisma chỉ quản lý dữ liệu nội bộ; sử dụng driver tương ứng để kết nối database bên ngoài.

Giai đoạn này chỉ làm:
- Danh sách connection.
- Tạo, xem, sửa, xóa connection.
- Test connection trước và sau khi lưu.
- Lưu credentials an toàn.

Chưa làm:
- SQL editor hoặc chạy SQL do người dùng nhập.
- Datasets, query parameters, widget binding.
- Browse table/schema hoặc preview dữ liệu nghiệp vụ.
- Scheduler, polling, truy vấn nền.
- Connection pool phục vụ runtime.
- Tích hợp Start/Stop project.
- Thay đổi luồng OPC UA/truyền thông hiện tại.

## B. VỊ TRÍ TRÊN GIAO DIỆN

Trong left sidebar của project:
- Thêm mục “Database” ngay bên dưới mục “Truyền thông”.
- Hai mục cùng cấp.
- Database mở trang riêng.
- Không đặt Database bên trong sidebar con, tab, dialog hoặc danh sách của Truyền thông.
- Dùng icon database từ hệ thống icon hiện có.
- Giữ đúng active state, collapsed state, tooltip và responsive behavior của sidebar.
- Route phải chứa projectId và tuân thủ route constants/helpers hiện có.
- Truy cập trực tiếp URL vẫn phải kiểm tra đăng nhập và quyền project.
- Không sửa sidebar quản trị toàn hệ thống nếu không thuộc luồng này.

Khảo sát cấu trúc thực tế để chọn route phù hợp, ví dụ: /projects/:projectId/database

## C. TRANG DATABASE

1. Header
- Tiêu đề: “Database”.
- Mô tả ngắn: “Quản lý kết nối cơ sở dữ liệu của dự án”.
- Nút “Thêm kết nối”.
- Trạng thái disabled/hidden theo quyền hiện có của project.

2. Danh sách — dùng component bảng và pagination có sẵn nếu phù hợp.

Các cột: Tên kết nối; Loại database; Máy chủ và cổng; Tên database; Kết quả kiểm tra gần nhất; Thời điểm kiểm tra; Thao tác.

Thao tác mỗi dòng: Test connection; Chỉnh sửa; Xóa.

Hỗ trợ:
- Tìm kiếm theo tên, host hoặc database name.
- Pagination theo convention hiện tại.
- Thứ tự mặc định ổn định.
- Loading, empty, load error và retry.
- Sau khi thêm/sửa/xóa, cập nhật hoặc invalidate đúng query key của project.

Empty state: nêu project chưa có database connection; có nút thêm connection nếu có quyền.

Không hiển thị: Password; Connection string chứa credentials; Trạng thái “Đang kết nối” liên tục khi không có kết nối thực tế.

3. Trạng thái kiểm tra — phân biệt:
- Chưa kiểm tra.
- Đang kiểm tra: trạng thái tạm thời trên frontend.
- Kiểm tra thành công.
- Kiểm tra thất bại.

Kết quả test chỉ phản ánh thời điểm đã kiểm tra. Không mô tả nó là trạng thái online/offline hiện tại.

Khi cấu hình ảnh hưởng đến kết nối thay đổi: đưa kết quả kiểm tra đã lưu về “Chưa kiểm tra”. Chỉ đổi tên không bắt buộc xóa kết quả test.

## D. FORM THÊM VÀ SỬA

Sử dụng Dialog/Sheet hoặc pattern form chuẩn của ứng dụng. Có nhãn hiển thị, validation inline và trạng thái đang xử lý.

1. Tên kết nối — bắt buộc; trim; giới hạn độ dài rõ ràng, đồng bộ FE/BE; không trùng tên trong cùng project; project khác được phép dùng cùng tên.
2. Loại database — PostgreSQL, MySQL, SQL Server. Có adapter thực sự cho cả ba; không tạo lựa chọn giả.
3. Host — bắt buộc; chấp nhận hostname hoặc IP, gồm IP nội bộ; không yêu cầu URL/connection string; không nhận protocol/path; không cấm địa chỉ mạng nội bộ.
4. Port — số nguyên 1–65535. Mặc định PostgreSQL 5432, MySQL 3306, SQL Server 1433. Khi đổi loại database, chỉ tự cập nhật port nếu người dùng chưa tùy chỉnh hoặc port vẫn là mặc định của loại trước.
5. Database name — bắt buộc; trim; không ghép trực tiếp vào SQL.
6. Username — bắt buộc (username/password auth). Chưa hỗ trợ Windows Integrated Authentication hoặc cơ chế khác.
7. Password
- Input có nút hiện/ẩn.
- Không trim password.
- Không tự điền password thật hoặc chuỗi mask giả từ API.
- Form sửa hiển thị “Đã lưu mật khẩu” dựa trên hasPassword.
- Để trống khi sửa nghĩa là giữ mật khẩu hiện tại.
- Giai đoạn này không hỗ trợ chủ động đổi thành password rỗng; ghi rõ trong validation/hint.
- Không lưu password vào localStorage, sessionStorage, URL hoặc persisted store.
- Xóa dữ liệu password trong form khi đóng/reset hoặc chuyển connection.
8. TLS
- Có lựa chọn sử dụng TLS.
- Khi bật TLS, mặc định xác minh chứng chỉ máy chủ.
- Cho phép cấu hình không xác minh chứng chỉ (chứng chỉ tự ký); mô tả ngắn, rõ ý nghĩa.
- Khi tắt TLS, không áp dụng tùy chọn xác minh chứng chỉ.
- Chưa làm upload CA/client certificate.
- Adapter phải ánh xạ chính xác tùy chọn TLS theo từng driver.
- Không âm thầm chuyển sang kết nối không mã hóa khi TLS thất bại.
9. Connect timeout — có mặc định và giới hạn trên rõ ràng; có thể đặt trong phần cấu hình nâng cao; phân biệt timeout kết nối với timeout của toàn bộ lần kiểm tra.

Các nút: Hủy; Test connection; Lưu / Lưu thay đổi.

Hành vi:
- Cho phép lưu cấu hình hợp lệ dù chưa test hoặc test thất bại.
- Test không tự lưu connection.
- Khi đang test, ngăn test trùng.
- Khi cấu hình đang test bị sửa, kết quả cũ không được ghi đè trạng thái của cấu hình mới.
- Lỗi test không xóa dữ liệu người dùng đã nhập.
- Form bẩn cần xử lý đóng/hủy theo pattern hiện có của ứng dụng.

## E. API CONTRACT

Tuân thủ global /api prefix và conventions controller/DTO/response hiện tại.

- GET /projects/:projectId/database-connections — danh sách có tìm kiếm và pagination.
- GET /projects/:projectId/database-connections/:connectionId — chi tiết, không có password/ciphertext.
- POST /projects/:projectId/database-connections — tạo.
- PATCH /projects/:projectId/database-connections/:connectionId — cập nhật. Password bị omit nghĩa là giữ nguyên. FE loại field password khỏi payload khi để trống trong form sửa.
- DELETE /projects/:projectId/database-connections/:connectionId — xóa connection thuộc project.
- POST /projects/:projectId/database-connections/test — test cấu hình nháp; nhận cấu hình và password; không tạo record.
- POST /projects/:projectId/database-connections/:connectionId/test
  - Không có override: test cấu hình đã lưu và cập nhật kết quả kiểm tra gần nhất.
  - Có override: test cấu hình đang chỉnh sửa; dùng password mới nếu gửi, nếu không dùng password đã lưu.
  - Test có override không lưu cấu hình và không cập nhật kết quả kiểm tra của record đã lưu.
  - Tách rõ hai trường hợp trong DTO và Swagger.

Có thể điều chỉnh tên route cho phù hợp code hiện tại nhưng phải giữ đủ hành vi.

Connection response chỉ gồm: id, projectId, name, type, host, port, databaseName, username, tlsEnabled, tlsVerifyCertificate, connectTimeoutMs, hasPassword, lastTestStatus, lastTestedAt, lastTestDurationMs, lastTestErrorCode (+ thông báo an toàn nếu cần), createdAt, updatedAt.

Test response: success, testedAt, durationMs, errorCode nếu thất bại, thông báo an toàn theo cơ chế lỗi/i18n hiện có.

Phân biệt:
- Lỗi validation/auth/not found: HTTP error theo convention.
- Kết nối bị từ chối hoặc sai credentials khi test hợp lệ: kết quả kiểm tra thất bại theo contract thống nhất.
- Không trả raw driver error hoặc stack trace cho frontend.

## F. BACKEND

Module riêng, ví dụ:

```
src/modules/database-connections/
  database-connections.module.ts
  database-connections.controller.ts
  database-connections.service.ts
  database-connection-test.service.ts
  database-credentials.service.ts
  dto/
  adapters/
    database-adapter.interface.ts
    postgres.adapter.ts
    mysql.adapter.ts
    sql-server.adapter.ts
```

Điều chỉnh theo source thực tế; không tạo abstraction không cần thiết.

Trách nhiệm:
- Controller: route, DTO, guards, response.
- Service: CRUD, project scope, orchestration.
- Credentials service: mã hóa/giải mã.
- Adapter: chuyển config sang driver, kết nối thử, query kiểm tra, cleanup.
- Không đưa logic driver vào controller.
- Không dùng Prisma datasource động để kết nối database của khách hàng.

Adapter contract đủ cho Test connection hiện tại. Chưa xây query engine hoặc pool manager.

Chọn driver được duy trì phù hợp Node.js và dependency hiện tại. Kiểm tra tài liệu chính thức khi cần (TLS, timeout, cleanup). Dùng package manager theo AGENTS.md. Pin version chính xác.

## G. TEST CONNECTION VÀ VÒNG ĐỜI TÀI NGUYÊN

Một lần test:
1. Kiểm tra quyền và project scope.
2. Validate cấu hình.
3. Lấy/giải mã credentials nếu cần.
4. Khởi tạo client hoặc pool tạm riêng cho lần test.
5. Kết nối đến database.
6. Chạy truy vấn kiểm tra tối thiểu, ví dụ SELECT 1.
7. Ghi nhận duration và kết quả an toàn.
8. Đóng toàn bộ tài nguyên trong finally.

Yêu cầu:
- Không tạo bảng, ghi dữ liệu hoặc sửa schema.
- Không dùng global connection pool của driver.
- Không giữ connection sau khi test.
- Timeout không chỉ dừng await; phải hủy hoặc đóng tài nguyên bên dưới.
- Xử lý trường hợp kết nối hoàn tất muộn sau timeout để không rò connection.
- Cleanup có giới hạn thời gian, không làm request treo.
- Không retry vô hạn.
- Không tự test khi mở trang, lưu cấu hình hoặc backend khởi động.
- Giới hạn số test đồng thời phù hợp.

Phân loại lỗi (khi driver cung cấp đủ thông tin): INVALID_CONFIG, AUTH_FAILED, CONNECTION_REFUSED, HOST_NOT_FOUND, CONNECT_TIMEOUT, DATABASE_NOT_FOUND, TLS_ERROR, CONNECTION_FAILED (không xác định). Không suy đoán loại lỗi bằng phân tích chuỗi thông báo nếu có error code của driver.

Kết quả test saved connection: chỉ cập nhật lastTest* nếu cấu hình vẫn là phiên bản đã test; không để lần test cũ ghi đè kết quả sau khi connection bị sửa (configVersion hoặc tương đương).

## H. SCHEMA VÀ MIGRATION

Model riêng, ví dụ ProjectDatabaseConnection: id, projectId, name, type, host, port, databaseName, username, encryptedPassword, (phiên bản định dạng mã hóa nếu cần), tlsEnabled, tlsVerifyCertificate, connectTimeoutMs, configVersion, lastTestStatus, lastTestedAt, lastTestDurationMs, lastTestErrorCode, lastTestErrorMessage an toàn nếu lưu, createdAt, updatedAt.

Yêu cầu:
- FK đến Project; onDelete phù hợp lifecycle project hiện có.
- Unique tên connection trong project.
- Index phục vụ list theo project.
- FE/BE/DB thống nhất quy tắc tên trùng.
- Tạo migration mới; không sửa migration đã áp dụng.
- Cập nhật tài liệu schema/ERD và bộ SQL độc lập nếu bị ảnh hưởng.
- Không thay đổi bảng Datasource hoặc di chuyển kết nối OPC UA.

## I. CREDENTIALS VÀ PHÂN QUYỀN

Credentials:
- Mã hóa có xác thực (AES-256-GCM), IV/nonce ngẫu nhiên mỗi lần.
- Khóa lấy từ cấu hình backend; validate định dạng và độ dài.
- Không có khóa mặc định hoặc fallback hard-code.
- Không lưu plaintext password; không trả ciphertext về API.
- Không log DTO chứa password, driver config hoặc connection string chứa secret.
- Thiếu khóa: thao tác phụ thuộc credentials lỗi rõ ràng và an toàn.
- Bổ sung .env.example và hướng dẫn thiết lập khóa; không đọc/in secret thật.
- Nêu rõ cần giữ khóa ổn định để giải mã credentials đã lưu.

Phân quyền:
- Tái sử dụng auth và project access hiện có.
- Xem danh sách/chi tiết theo quyền đọc project.
- Tạo/sửa/xóa/test theo quyền cấu hình project.
- Test cấu hình nháp cũng được bảo vệ quyền.
- Lookup connection luôn ràng buộc cả connectionId và projectId.
- Không cho project A test/sửa/xóa connection của project B.
- Không mở public API cho runtime.

## J. FRONTEND IMPLEMENTATION

Feature riêng, ví dụ:

```
features/database-connections/
  components/ hooks/ services/ schemas/ types/ utils/ constants/
  database-connections.keys.ts
```

- Tái sử dụng api/httpClient hiện có.
- API calls qua TanStack Query hooks; query keys chứa projectId.
- Không tạo auth store hoặc HTTP client riêng.
- React Hook Form + Zod theo conventions.
- Mapper tách form values và API payload.
- i18n đủ vi/en/zh cho label, hint, validation, lỗi, trạng thái, toast.
- Dùng error code ổn định để hiển thị lỗi đã dịch.
- Component shadcn/ui; không hard-code màu hoặc button HTML thay thế.
- Keyboard navigation và accessible name đầy đủ.
- Chuyển project không lộ danh sách, kết quả test hoặc form của project trước.
- Mutation chứa password không được persist; reset trạng thái khi hoàn tất/đóng form.

## K. TEST VÀ VERIFICATION

Backend tests: CRUD; validation host/port/type/required; trùng tên cùng project; cùng tên hai project; unauthorized/forbidden và cross-project; API không trả password/ciphertext; create/update mã hóa password; sửa không gửi password giữ credentials cũ; test draft không lưu record; test edit dùng password đã lưu; test override không cập nhật lastTest; saved test cập nhật đúng phiên bản; success/failure/timeout đều cleanup; timeout không rò connection hoàn tất muộn; driver errors chuẩn hóa an toàn.

Frontend tests: payload thêm/sửa; password trống khi sửa bị omit; default port và đổi type; validation và hiển thị lỗi; pending/success/failure Test connection; kết quả test cũ không áp dụng cho form đã đổi; invalidate đúng cache project; Database là mục riêng dưới Truyền thông.

Chạy checks theo AGENTS.md. Không chạy migration/seed trên môi trường chưa xác định.

Nếu không có PostgreSQL/MySQL/SQL Server ngoài để test thực tế: dùng unit/integration tests với mock; nêu rõ từng loại chưa xác minh kết nối thực tế; không coi mock test là bằng chứng kết nối thành công.

## L. TIÊU CHÍ HOÀN THÀNH

- Sidebar có mục Database riêng ngay dưới Truyền thông.
- Mỗi project quản lý connection riêng.
- CRUD/list hoạt động xuyên FE → BE → Prisma.
- Adapter thực sự cho PostgreSQL, MySQL, SQL Server.
- Test connection trước/sau lưu với cleanup và timeout.
- Credentials mã hóa, không lộ qua API/log.
- Không có connection thường trực.
- Không ảnh hưởng luồng truyền thông/OPC UA.
- Không có nút giả hoặc chức năng ngoài phạm vi.
- Checks bắt buộc đã chạy hoặc báo rõ lý do chưa chạy.

Khi bàn giao: tóm tắt chức năng và file chính; kết quả kiểm tra; biến môi trường mới và cách cấu hình an toàn; migration cần chạy và trạng thái đã/chưa thực thi; giới hạn kiểm thử thực tế còn lại. Không tự commit, push hoặc deploy.
