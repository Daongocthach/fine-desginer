# Requirements — Database Connections (Giai đoạn 1)

Nguồn chuẩn: `.agents/tasks/database-connections/spec.md` (spec gốc của người dùng, mục A–L). Nếu tài liệu này mâu thuẫn với spec, spec thắng. Các mục "Quyết định [Dn]" ghi lại chỗ spec mơ hồ đã được chốt theo convention hiện có trong source, kèm file làm căn cứ.

## 1. Summary

Thêm cho mỗi project khả năng quản lý cấu hình kết nối đến database bên ngoài (PostgreSQL, MySQL, SQL Server) và kiểm tra kết nối theo yêu cầu. Gồm: mục "Database" mới trên rail sidebar project (ngay dưới "Truyền thông", cùng cấp) mở trang riêng `/projects/:projectId/database`; danh sách có tìm kiếm/phân trang server-side; form thêm/sửa; xóa; Test connection cho cấu hình nháp và cấu hình đã lưu (có/không override); lưu password mã hóa AES-256-GCM. Backend có module NestJS riêng, adapter thật cho từng driver, mỗi lần test dùng client tạm, có timeout, cleanup và giới hạn đồng thời. Không có kết nối thường trực, không đụng luồng OPC UA/Datasource.

Bối cảnh source đã khảo sát:

- Rail sidebar project: `designer-web/src/features/designer/components/DesignerProjectSidebar.tsx` (mảng `TABS`; "Truyền thông" = `id: 'communication'`, icon `Cable`; mục "Biến" = `tags` đang dùng icon lucide `Database`). Rail chỉ hiển thị trong trang designer (`/designer/:screenId`).
- Route: `designer-web/src/constants/routes.ts` (`ROUTE_PATTERNS`, `paths`), đăng ký ở `designer-web/src/app/router.tsx` dưới `ProtectedRoute` + `PermissionRoute permissions={[PERMISSIONS.designerAccess]}`.
- Trang CRUD tương tự: `designer-web/src/pages/ConnectionsPage.tsx` + `features/datasources/*` (SearchField, ListPagination, EmptyState, ErrorBanner, LoadingState, ConnectionFormDialog với RHF+Zod, mapper).
- Backend project-scoped: `designer-server/src/modules/runtime/runtime-admin.controller.ts` (`@Controller('projects/:projectId/runtime')`, `@ProjectAccess(..., 'project')`); guard `common/guards/project-access.guard.ts`; filter `common/filters/http-exception.filter.ts`; env `config/env.validation.ts`; global prefix `api` + `ValidationPipe({ whitelist, forbidNonWhitelisted, transform })` ở `main.ts`.
- Phân trang server-side: `modules/projects/dto/project-tag-list.dto.ts` + `ProjectsService.tagPage` → `{ items, total, offset, limit }`, thứ tự ổn định `[{ name: 'asc' }, { id: 'asc' }]` (`tag-list-query.ts`).
- Migration: Prisma mới nhất `20261010000000_widget_catalog_radio_and_default_cleanup`; SQL độc lập mới nhất `026_...` → mới là `027`.

## 2. Quyết định đã chốt theo convention

- **D1 — Route trang**: `ROUTE_PATTERNS.projectDatabase = '/projects/:projectId/database'`, `paths.projectDatabase(projectId)`; đăng ký trong nhóm `PermissionRoute designerAccess` cạnh `projectDashboard` (`router.tsx`). Quyền project thực tế được kiểm ở backend (API trả 403/404) và trang hiển thị lỗi tương ứng.
- **D2 — Database không phải tab của rail**: mục Database điều hướng (`navigate(paths.projectDatabase(projectId))`), không thêm vào `ProjectSidebarTab` được persist (`designer-preferences.store.ts` → `parseSidebarTab`), để lần mở designer sau không khôi phục về một tab không tồn tại.
- **D3 — Icon**: lucide `DatabaseZap`. Lý do: lucide `Database` đã được mục "Biến" (`tags`) dùng trong `DesignerProjectSidebar.tsx`; dùng icon trùng gây nhầm. Không đổi icon của "Biến" (ngoài phạm vi).
- **D4 — Quyền**: đọc (list/detail) = `ProjectPermission.VIEW`; tạo/sửa/xóa/test (kể cả test nháp) = `ProjectPermission.ADMIN`. Căn cứ: "cấu hình project" (`PATCH /projects/:id`) và quản lý credentials runtime (`runtime-admin.controller.ts`) đều yêu cầu ADMIN. System role `ADMIN` bypass như guard hiện có; `OPERATOR` bị hạ xuống VIEW. FE dùng `project.accessPermission === 'ADMIN'` như `ProjectRuntimeAccessPanel`.
- **D5 — Resource guard**: dùng `@ProjectAccess(perm, 'project')` với route param `:projectId`; tham số connection đặt tên `:connectionId` (không phải `:id`) để guard luôn lấy project từ `:projectId`. Service luôn lookup bằng cặp `{ id: connectionId, projectId }`.
- **D6 — Phân trang**: server-side `offset`/`limit`, response `{ items, total, offset, limit }` theo `project-tag-list.dto.ts`. `limit` mặc định 20, tối đa 100 (khớp `PAGE_SIZE_OPTIONS = [10, 20, 50, 100]` và mặc định 20 trong `hooks/usePagination.ts`). Thứ tự `name asc, id asc`. FE nạp `ListPagination` bằng state page/pageSize của trang (component chỉ cần các trường `PaginationControls`).
- **D7 — Trùng tên**: so sánh không phân biệt hoa thường sau `trim` + Unicode NFKC, giống `DatasourcesService.normalizeConnectionName`. DB enforce bằng cột chuẩn hóa `name_key` + unique `(project_id, name_key)` (Prisma không biểu diễn được functional index). Vi phạm → `409` code `DATABASE_CONNECTION_NAME_TAKEN`.
- **D8 — Độ dài**: name ≤ 150 (khớp `CONNECTION_NAME_MAX_LENGTH`), host ≤ 253, databaseName ≤ 128, username ≤ 128, password 1–512 ký tự, search `q` ≤ 200 (khớp `ProjectTagSearchQueryDto`).
- **D9 — Lỗi HTTP**: dùng exception NestJS với body `{ message, code }` (pattern `ConflictException({ message, code })` ở `datasources.service.ts`); FE đọc `ApiError.code` qua `extractErrorCode` (`services/api/api-error.ts`) và dịch theo code.
- **D10 — Dirty form**: đóng/hủy form bẩn hỏi `window.confirm(t('...discardConfirm'))`, theo `AgentSettingsDialog.tsx` và `CodeEditorDialog.tsx`.
- **D11 — Khóa mã hóa**: biến `DATABASE_CONNECTIONS_ENCRYPTION_KEY` (base64 của đúng 32 byte). Không bắt buộc khi boot (để các chức năng khác không bị chặn); nếu có mặt mà sai định dạng/độ dài → app không khởi động (validate trong `env.validation.ts`, cùng kiểu với `JWT_SECRET`). Thiếu khóa → thao tác cần credentials trả `503` code `DATABASE_CREDENTIALS_KEY_MISSING`.
- **D12 — Password khi tạo**: bắt buộc (≥1 ký tự) vì phase 1 chỉ hỗ trợ username/password và không hỗ trợ password rỗng. `hasPassword` vẫn có trong response để giữ contract.
- **D13 — Mã lỗi bổ sung `TEST_TIMEOUT`**: để phân biệt timeout kết nối (`CONNECT_TIMEOUT`) với timeout toàn bộ lần test như spec D.9 yêu cầu.
- **D14 — Không lưu `lastTestErrorMessage`**: chỉ lưu `lastTestErrorCode`; FE hiển thị thông báo đã dịch theo code. Response kèm `message` an toàn, cố định theo code (tiếng Anh, như các message API hiện có).
- **D15 — Không có allowlist host**: khác `OPC_UA_ALLOWED_HOSTS`, spec yêu cầu không cấm địa chỉ nội bộ. Rủi ro dò mạng nội bộ được giảm bằng quyền ADMIN, rate limit và giới hạn đồng thời (FR-G).
- **D16 — Rate limit**: endpoint test dùng `@UseGuards(UserThrottlerGuard)` + `@Throttle({ default: { limit: 20, ttl: 60_000 } })` theo `designer-agent.controller.ts`.

## 3. Functional Requirements (EARS)

### A. Kiến trúc

- FR-A1: Mỗi database connection SHALL thuộc đúng một project; hệ thống SHALL NOT chia sẻ cấu hình hay credentials giữa các project.
- FR-A2: Backend SHALL kết nối database bên ngoài bằng driver riêng của từng loại (`pg`, `mysql2`, `mssql`); SHALL NOT dùng Prisma hoặc datasource Prisma động cho database bên ngoài. Prisma chỉ lưu cấu hình trong PostgreSQL nội bộ.
- FR-A3: Hệ thống SHALL NOT thay đổi bảng `datasources`, luồng OPC UA/truyền thông, Start/Stop project.

### B. Sidebar và route

- FR-B1: Rail trong `DesignerProjectSidebar` SHALL có mục "Database" đặt ngay sau `communication` trong `TABS`, cùng cấp, cùng kiểu nút (label ngắn, `title`/`aria-label` từ i18n, kích thước, style active/hover hiện có).
- FR-B2: WHEN người dùng chọn mục Database, hệ thống SHALL điều hướng đến `paths.projectDatabase(projectId)`; SHALL NOT mở tab con, dialog hay danh sách bên trong Truyền thông.
- FR-B3: Trang Database SHALL hiển thị cùng rail điều hướng project với mục Database ở trạng thái active; WHEN người dùng chọn một mục khác trên rail, hệ thống SHALL quay về designer của project (`paths.project(projectId)`), với mục dạng tab thì chọn sẵn tab đó.
- FR-B4: Hành vi collapsed/expand, tooltip, cuộn dọc rail và breakpoint 900px/600px hiện có SHALL không đổi.
- FR-B5: WHEN truy cập trực tiếp URL trang Database chưa đăng nhập, `ProtectedRoute` SHALL chuyển về đăng nhập và giữ intended destination; WHEN API trả 403/404, trang SHALL hiển thị trạng thái lỗi, không hiển thị dữ liệu.
- FR-B6: Sidebar quản trị hệ thống (`DashboardNav`) SHALL không bị sửa.

### C. Trang Database

- FR-C1: Header SHALL có tiêu đề "Database", mô tả "Quản lý kết nối cơ sở dữ liệu của dự án" và nút "Thêm kết nối". IF người dùng không có quyền ADMIN của project, nút thêm và các thao tác ghi (Test, Sửa, Xóa) SHALL bị ẩn.
- FR-C2: Bảng SHALL có cột: Tên kết nối, Loại database, Máy chủ:cổng, Tên database, Kết quả kiểm tra gần nhất, Thời điểm kiểm tra, Thao tác. Dùng primitives `table.tsx` và `ListPagination`.
- FR-C3: Ô tìm kiếm (`SearchField`) SHALL lọc server-side, không phân biệt hoa thường, theo name, host hoặc databaseName; WHEN chuỗi tìm kiếm đổi, trang SHALL về trang 1. Input có debounce để không gửi request mỗi phím.
- FR-C4: Danh sách SHALL hiển thị: loading (`LoadingState`), empty (`EmptyState` — "Dự án chưa có kết nối database" + nút thêm nếu có quyền), empty-khi-tìm-kiếm (không có nút thêm), load error (`ErrorBanner`) với nút thử lại.
- FR-C5: WHEN thêm/sửa/xóa/test-đã-lưu thành công, hệ thống SHALL invalidate `databaseConnectionKeys.lists(projectId)` (và `detail(projectId, id)` khi có); SHALL NOT invalidate key của project khác.
- FR-C6: Trang SHALL NOT hiển thị password, ciphertext, connection string hoặc trạng thái "Đang kết nối"/online/offline.
- FR-C7: Trạng thái kiểm tra SHALL có 4 giá trị hiển thị: Chưa kiểm tra (`lastTestStatus = null`), Đang kiểm tra (chỉ trên FE, khi request test đang chạy), Thành công (`SUCCESS`), Thất bại (`FAILED` + thông báo dịch theo `lastTestErrorCode`). Thời điểm kiểm tra định dạng theo locale (`utils/date.utils.ts`); nhãn diễn đạt "kết quả lần kiểm tra lúc …", không dùng từ online/offline.
- FR-C8: WHEN người dùng bấm Test trên một dòng, dòng đó SHALL hiển thị "Đang kiểm tra" và nút test của dòng bị vô hiệu cho đến khi xong; kết quả báo bằng toast và danh sách được làm mới.
- FR-C9: Xóa SHALL qua `AlertDialog` xác nhận nêu tên connection.

### D. Form thêm/sửa

- FR-D1: Form SHALL là `Dialog` (pattern `ConnectionFormDialog`) dùng React Hook Form + Zod (`schemas/database-connection.schema.ts`), mỗi field có label hiển thị, lỗi inline qua `useFieldError`, lỗi server qua `FormErrorAlert`.
- FR-D2 Tên: `requiredText(150)`; WHEN trùng (D7), BE trả 409 và FE hiển thị lỗi inline ở field name.
- FR-D3 Loại: Select gồm `POSTGRESQL`, `MYSQL`, `SQL_SERVER` (nhãn PostgreSQL, MySQL, SQL Server); cả ba có adapter thật.
- FR-D4 Host: bắt buộc, trim, ≤253; SHALL chấp nhận hostname (nhãn RFC 1123), IPv4, IPv6 (không ngoặc vuông), kể cả dải nội bộ/localhost; SHALL từ chối chuỗi chứa khoảng trắng, `://`, `/`, `\`, `?`, `#`, `@` hoặc `host:port` (với IPv4/hostname). FE và BE dùng cùng quy tắc.
- FR-D5 Port: số nguyên 1–65535, bắt buộc. Mặc định PostgreSQL 5432, MySQL 3306, SQL Server 1433. WHEN loại database đổi, form SHALL đặt port bằng mặc định của loại mới chỉ khi port hiện tại rỗng hoặc bằng mặc định của loại cũ; ngược lại giữ nguyên.
- FR-D6 Database name: `requiredText(128)`; BE chỉ truyền qua option của driver, SHALL NOT ghép vào SQL.
- FR-D7 Username: `requiredText(128)`. Hint nêu chỉ hỗ trợ đăng nhập username/password (chưa hỗ trợ Windows Integrated Authentication).
- FR-D8 Password:
  - Input `type=password` có nút hiện/ẩn (icon button có `aria-label`, `aria-pressed`); không trim (`secretText(512)`).
  - Tạo mới: bắt buộc. Sửa: để trống = giữ nguyên; FE SHALL loại field `password` khỏi payload PATCH khi rỗng; hint "Đã lưu mật khẩu — để trống để giữ nguyên. Chưa hỗ trợ đổi thành mật khẩu rỗng" hiển thị khi `hasPassword`.
  - Form SHALL NOT điền giá trị password hay chuỗi mask từ API.
  - Password SHALL NOT được ghi vào localStorage/sessionStorage/URL/Zustand persist/query cache; mutation chứa password SHALL không persist và `reset()` sau khi xong.
  - WHEN form đóng, reset hoặc chuyển connection/project, giá trị password SHALL bị xóa (form unmount theo `key` connection như `ConnectionFormDialog`).
- FR-D9 TLS: Switch "Sử dụng TLS" (mặc định tắt). WHEN bật, "Xác minh chứng chỉ máy chủ" SHALL mặc định bật; cho phép tắt kèm mô tả "Chấp nhận chứng chỉ tự ký; kết nối vẫn được mã hóa nhưng không chống giả mạo máy chủ". WHEN TLS tắt, ô xác minh SHALL bị vô hiệu và BE lưu `tlsVerifyCertificate = true` (giá trị trung tính, không áp dụng). Không có upload CA/client certificate.
- FR-D10 Connect timeout: trong phần "Nâng cao" (thu gọn mặc định), đơn vị giây trên UI, lưu `connectTimeoutMs`; mặc định 10 000 ms, khoảng 1 000–60 000 ms. Hint nêu đây là thời gian chờ thiết lập kết nối; toàn bộ lần kiểm tra có giới hạn riêng (FR-G4).
- FR-D11 Nút: Hủy, Test connection, Lưu (tạo) / Lưu thay đổi (sửa). Lưu SHALL được phép khi cấu hình hợp lệ dù chưa test hoặc test thất bại; lưu SHALL NOT tự test; test SHALL NOT tự lưu.
- FR-D12 Test trong form: WHEN tạo mới → gọi test nháp (cần password). WHEN sửa → gọi test của connection với `override` = giá trị form, kèm `password` chỉ khi người dùng nhập. Test chỉ chạy khi các field kết nối hợp lệ (validate trước).
- FR-D13 Khi một test đang chạy, nút Test SHALL bị vô hiệu (không gửi trùng). FE SHALL ghi lại fingerprint các field kết nối lúc bắt đầu test; WHEN kết quả về mà fingerprint đã khác, kết quả SHALL bị bỏ (không hiển thị như kết quả của cấu hình hiện tại).
- FR-D14 Lỗi test hay lỗi lưu SHALL NOT xóa dữ liệu đã nhập. Kết quả test hiển thị inline trong form (thành công/thất bại + thông báo dịch + thời lượng).
- FR-D15 WHEN người dùng đóng/hủy form có thay đổi chưa lưu, hệ thống SHALL hỏi xác nhận (D10); khi đang lưu SHALL không đóng.

### E. API contract (dưới `/api`, Swagger tag "Database connections", `@ApiBearerAuth`)

| Method | Path | Quyền | Thành công |
|---|---|---|---|
| GET | `/projects/:projectId/database-connections?q&offset&limit` | VIEW | 200 `{ items, total, offset, limit }` |
| GET | `/projects/:projectId/database-connections/:connectionId` | VIEW | 200 connection |
| POST | `/projects/:projectId/database-connections` | ADMIN | 201 connection |
| PATCH | `/projects/:projectId/database-connections/:connectionId` | ADMIN | 200 connection |
| DELETE | `/projects/:projectId/database-connections/:connectionId` | ADMIN | 200 `{ id }` |
| POST | `/projects/:projectId/database-connections/test` | ADMIN | 200 test result |
| POST | `/projects/:projectId/database-connections/:connectionId/test` | ADMIN | 200 test result |

- FR-E1: Path params SHALL qua `ParseUUIDPipe`. Body/query qua DTO class-validator; field lạ → 400 (`forbidNonWhitelisted`).
- FR-E2 Create DTO: `name, type, host, port, databaseName, username, password, tlsEnabled?, tlsVerifyCertificate?, connectTimeoutMs?` theo quy tắc FR-D. Update DTO: mọi field optional; `password` omit = giữ nguyên; `password: ""` → 400.
- FR-E3 Draft test DTO: cùng field như create (password bắt buộc), không có `name`; không tạo record.
- FR-E4 Saved test DTO: body `{}` hoặc không body → test cấu hình đã lưu và cập nhật `lastTest*` (FR-G7). Body `{ override: { type, host, port, databaseName, username, tlsEnabled, tlsVerifyCertificate, connectTimeoutMs, password? } }` → test cấu hình override (mọi field kết nối bắt buộc trừ password; thiếu password dùng password đã lưu); SHALL NOT lưu cấu hình và SHALL NOT cập nhật `lastTest*`. Swagger mô tả riêng hai trường hợp.
- FR-E5 Connection response chỉ gồm: `id, projectId, name, type, host, port, databaseName, username, tlsEnabled, tlsVerifyCertificate, connectTimeoutMs, hasPassword, lastTestStatus ('SUCCESS'|'FAILED'|null), lastTestedAt, lastTestDurationMs, lastTestErrorCode, createdAt, updatedAt`. SHALL NOT có `encryptedPassword`, `nameKey`, `configVersion`, `encryptionVersion`, password. Dùng `select` tường minh trong Prisma.
- FR-E6 Test response: `{ success: boolean, testedAt: ISO string, durationMs: number, errorCode?: DatabaseTestErrorCode, message: string }`; `message` là câu an toàn cố định theo code.
- FR-E7 Phân loại phản hồi:
  - 400: validation DTO; 401: chưa đăng nhập; 403: thiếu quyền; 404: project/connection không tồn tại hoặc thuộc project khác (`DATABASE_CONNECTION_NOT_FOUND`); 409: trùng tên (`DATABASE_CONNECTION_NAME_TAKEN`) hoặc không giải mã được credentials đã lưu (`DATABASE_CREDENTIALS_UNREADABLE`); 429: vượt rate limit hoặc giới hạn đồng thời (`DATABASE_TEST_BUSY`); 503: thiếu khóa (`DATABASE_CREDENTIALS_KEY_MISSING`).
  - Test hợp lệ nhưng kết nối thất bại (từ chối, sai credentials, timeout…) SHALL trả 200 với `success: false` + `errorCode`.
  - SHALL NOT trả raw driver error, stack trace, host/username trong message lỗi.

### F. Backend module

- FR-F1: Module `designer-server/src/modules/database-connections/` đăng ký trong `AppModule`, gồm: `database-connections.module.ts`, `database-connections.controller.ts`, `database-connections.service.ts` (CRUD, project scope, orchestration, cập nhật lastTest*), `database-connection-test.service.ts` (timeout, concurrency, phân loại lỗi, gọi adapter), `database-credentials.service.ts` (mã hóa/giải mã), `dto/`, `adapters/` (`database-adapter.interface.ts`, `postgres.adapter.ts`, `mysql.adapter.ts`, `sql-server.adapter.ts`), file hằng số chung (giới hạn, port mặc định, mã lỗi).
- FR-F2: Controller chỉ chứa route/DTO/decorator/status (`@HttpCode(200)` cho hai endpoint test); không có logic driver.
- FR-F3: Adapter contract chỉ đủ cho test: nhận config đã giải mã + `AbortSignal`/deadline, kết nối, chạy truy vấn kiểm tra tối thiểu cố định (`SELECT 1`), đóng tài nguyên, trả lỗi gốc để test service phân loại; chưa có query engine/pool manager.
- FR-F4: Driver: `pg`, `mysql2`, `mssql` (tedious) — bản stable hiện hành, tương thích Node của dự án, cài bằng pnpm, pin version chính xác (không `^`). Kiểm tra tài liệu chính thức cho TLS/timeout/cleanup trước khi chốt mapping.
- FR-F5 TLS mapping (không fallback plaintext khi TLS lỗi):
  - PostgreSQL: TLS tắt → `ssl: false`; bật → `ssl: { rejectUnauthorized: verify }` (kèm `servername` = host khi host là hostname).
  - MySQL: tắt → không có `ssl`; bật → `ssl: { rejectUnauthorized: verify }`.
  - SQL Server: `options.encrypt = tlsEnabled`, `options.trustServerCertificate = !verify` khi bật (khi tắt `trustServerCertificate = false`).

### G. Test connection và vòng đời tài nguyên

- FR-G1: Mỗi lần test SHALL theo thứ tự: guard quyền/project → validate DTO → (saved) lookup `{id, projectId}` + giải mã password → tạo client/pool tạm riêng → connect → `SELECT 1` → ghi duration/kết quả → đóng mọi tài nguyên trong `finally`.
- FR-G2: Test SHALL NOT tạo bảng, ghi dữ liệu, sửa schema hay chạy SQL do người dùng nhập; SHALL NOT dùng global pool của driver (`mssql` phải dùng `new ConnectionPool(config)` riêng với `max: 1`, không dùng `sql.connect()` toàn cục); SHALL NOT giữ connection sau khi trả kết quả.
- FR-G3: Driver connect timeout = `connectTimeoutMs` (PG `connectionTimeoutMillis`, MySQL `connectTimeout`, mssql `connectionTimeout`); hết hạn → `CONNECT_TIMEOUT`.
- FR-G4: Timeout toàn bộ lần test = `connectTimeoutMs + 5 000 ms` (truy vấn kiểm tra cũng có `query/request timeout` 5 000 ms). Vượt → `TEST_TIMEOUT`. Khi timeout, hệ thống SHALL chủ động hủy/đóng socket/client bên dưới, không chỉ dừng `await`.
- FR-G5: IF kết nối hoàn tất sau khi đã timeout, client đó SHALL bị đóng ngay khi resolve (không rò connection).
- FR-G6: Cleanup SHALL có giới hạn 5 000 ms; quá hạn thì hủy cưỡng bức (destroy socket) và trả kết quả, không treo request. Không retry tự động (driver retry tắt, ví dụ mssql không reconnect).
- FR-G7: Test đã lưu (không override) SHALL cập nhật `lastTestStatus/At/DurationMs/ErrorCode` bằng điều kiện `WHERE id AND project_id AND config_version = <version lúc đọc>`; nếu 0 dòng (đã sửa/xóa) thì bỏ qua cập nhật nhưng vẫn trả kết quả test.
- FR-G8: Giới hạn đồng thời trong một process: tối đa 8 test toàn hệ thống và 2 test mỗi project; vượt → 429 `DATABASE_TEST_BUSY` ngay, không xếp hàng. Kèm rate limit D16.
- FR-G9: Hệ thống SHALL NOT tự test khi mở trang, khi lưu, hay khi backend khởi động.
- FR-G10 Phân loại lỗi (ưu tiên error code của driver/Node, chỉ dùng message khi driver không có code):
  - `AUTH_FAILED`: PG SQLSTATE `28P01`/`28000`; MySQL `ER_ACCESS_DENIED_ERROR` (1045); SQL Server login error 18456 (`ELOGIN`).
  - `DATABASE_NOT_FOUND`: PG `3D000`; MySQL `ER_BAD_DB_ERROR` (1049); SQL Server 4060.
  - `CONNECTION_REFUSED`: `ECONNREFUSED`. `HOST_NOT_FOUND`: `ENOTFOUND`/`EAI_AGAIN`. `CONNECT_TIMEOUT`: `ETIMEDOUT`/timeout của driver lúc connect (`ETIMEOUT` mssql).
  - `TLS_ERROR`: lỗi TLS của Node (`DEPTH_ZERO_SELF_SIGNED_CERT`, `SELF_SIGNED_CERT_IN_CHAIN`, `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, `CERT_HAS_EXPIRED`, `ERR_TLS_CERT_ALTNAME_INVALID`, `EPROTO`…) hoặc server không hỗ trợ TLS khi đã bật TLS.
  - `INVALID_CONFIG`: driver từ chối cấu hình trước khi kết nối. `TEST_TIMEOUT`: FR-G4. `CONNECTION_FAILED`: mọi trường hợp còn lại.
  - Lỗi bọc nhiều lớp (mssql `ConnectionError.originalError`, `AggregateError`) SHALL được duyệt để tìm code.
- FR-G11: Log: test thất bại ghi `Logger.warn` với `projectId`, `connectionId` (nếu có), `type`, `errorCode`, `durationMs`; lỗi không phân loại được ghi thêm tên lớp lỗi và driver code ở `debug`. SHALL NOT log DTO, password, ciphertext, driver config hay connection string.

### H. Schema và migration

- FR-H1 Model Prisma `ProjectDatabaseConnection` → bảng `project_database_connections` (snake_case `@map`, theo `schema.prisma`): `id uuid pk default gen_random_uuid()`, `project_id uuid FK → projects ON DELETE CASCADE` (khớp `Tag`), `name varchar(150)`, `name_key varchar(150)`, `type varchar(20)` (`POSTGRESQL|MYSQL|SQL_SERVER`, CHECK constraint), `host varchar(253)`, `port int` (CHECK 1–65535), `database_name varchar(128)`, `username varchar(128)`, `encrypted_password text` (NOT NULL), `encryption_version smallint default 1`, `tls_enabled bool default false`, `tls_verify_certificate bool default true`, `connect_timeout_ms int default 10000` (CHECK 1000–60000), `config_version int default 1`, `last_test_status varchar(20) null` (CHECK `SUCCESS|FAILED`), `last_tested_at timestamptz null`, `last_test_duration_ms int null`, `last_test_error_code varchar(50) null`, `created_at`, `updated_at timestamptz(6)`.
- FR-H2: Unique `uq_project_database_connections_project_name_key (project_id, name_key)`; index phục vụ list `idx_project_database_connections_project_name (project_id, name, id)`.
- FR-H3: WHEN một field ảnh hưởng kết nối (`type, host, port, databaseName, username, password, tlsEnabled, tlsVerifyCertificate, connectTimeoutMs`) đổi giá trị thực sự, service SHALL tăng `configVersion` và đặt `lastTest*` về null trong cùng câu update; chỉ đổi `name` SHALL giữ kết quả test.
- FR-H4: Tạo Prisma migration mới `20261011000000_add_project_database_connections` và SQL độc lập `database/migrations/027_add_project_database_connections.sql` có nội dung tương đương (BEGIN/COMMIT, idempotent theo convention của 026); không sửa migration cũ. Cập nhật `database/docs/database-schema.md`, `database/docs/erd.md`, `database/README.md` (thứ tự migration). Bảng mới, không cần backfill.

### I. Credentials và phân quyền

- FR-I1: Password SHALL được mã hóa AES-256-GCM, IV 12 byte ngẫu nhiên mỗi lần mã hóa, auth tag 16 byte; định dạng lưu có version (`encryption_version`). AAD SHALL gắn với `projectId` và `connectionId` để ciphertext chép sang dòng khác không giải mã được (id được sinh ở app trước khi insert).
- FR-I2: Khóa từ `DATABASE_CONNECTIONS_ENCRYPTION_KEY` theo D11; không có khóa mặc định/fallback hard-code. `.env.example` thêm biến rỗng + chú thích cách sinh (`openssl rand -base64 32`) và cảnh báo phải giữ khóa ổn định, mất/đổi khóa thì credentials đã lưu không giải mã được (cần nhập lại password).
- FR-I3: Thiếu khóa: create, update có password, draft test, saved test → 503 `DATABASE_CREDENTIALS_KEY_MISSING`; list/detail/delete/update không password vẫn hoạt động. Giải mã thất bại (sai khóa/dữ liệu hỏng) → 409 `DATABASE_CREDENTIALS_UNREADABLE`, không log ciphertext.
- FR-I4: Không lưu plaintext password; không trả ciphertext; không log password/DTO/config.
- FR-I5: Quyền theo D4/D5; mọi truy vấn connection SHALL có `projectId` trong `where`; project A SHALL NOT xem/sửa/xóa/test connection của project B (trả 404). Không có endpoint public/runtime.

### J. Frontend

- FR-J1: Feature `designer-web/src/features/database-connections/` theo cấu trúc trong `designer-web/AGENTS.md`: `components/`, `hooks/`, `services/database-connection.service.ts`, `schemas/`, `types/`, `utils/database-connection.mapper.ts`, `constants/`, `database-connections.keys.ts`, `index.ts` (không export UI). Page `src/pages/ProjectDatabasePage.tsx` (default export, lazy).
- FR-J2: Service dùng `api`/`withQuery` từ `@/services/api`; truyền `signal` cho GET. Không tạo HTTP client hay auth store mới.
- FR-J3: Query key factory: `all = ['database-connections']`, `project(projectId)`, `lists(projectId)`, `list(projectId, { q, offset, limit })`, `detail(projectId, id)` — mọi key chứa projectId.
- FR-J4: Mapper tách form values ↔ payload: `toCreatePayload`, `toUpdatePayload` (bỏ `password` rỗng, `tlsVerifyCertificate` theo FR-D9), `toTestOverride`, `toFormValues(connection)` (password luôn `''`).
- FR-J5: i18n đủ key ở `vi.ts` (nguồn), `en.ts`, `zh.ts` cho label, hint, validation, trạng thái, mã lỗi test, mã lỗi HTTP, toast, aria-label. Tên sản phẩm PostgreSQL/MySQL/SQL Server không dịch.
- FR-J6: Chỉ dùng shadcn/ui primitives (`Button`, `Input`, `Select`, `Switch`, `Dialog`, `AlertDialog`, `Badge`, `table`) và token màu; không `<button>` trần, không hard-code màu.
- FR-J7: Mọi control có accessible name; điều hướng bàn phím đầy đủ (Tab, Enter/Space, Esc đóng dialog có hỏi khi bẩn); kết quả/lỗi test dùng `role="status"`/`role="alert"`.
- FR-J8: WHEN `projectId` đổi, trang SHALL reset search/page/form/test state và không hiển thị dữ liệu project trước (key theo projectId, form/page keyed theo projectId).

## 4. Non-Functional Requirements

- NFR-1 Bảo mật: không có secret trong log, response, URL, storage trình duyệt; payload chứa password chỉ đi qua body HTTPS/HTTP của API hiện có.
- NFR-2 Tài nguyên: không có connection nào tồn tại sau khi request test kết thúc; thời gian tối đa của một request test ≤ `connectTimeoutMs + 5 s + 5 s cleanup` (≤ 70 s).
- NFR-3 Tương thích: không thay đổi hành vi OPC UA, datasources, designer autosave, sidebar collapsed/tab persist.
- NFR-4 Hiệu năng list: một query `findMany` + `count` trong `$transaction`, dùng index FR-H2.

## 5. Acceptance Criteria

Sidebar / route
1. Trong designer, rail hiển thị "Database" ngay dưới "Truyền thông", icon `DatabaseZap`, có `title`/`aria-label`; bấm vào điều hướng tới `/projects/<id>/database`.
2. Trên trang Database, rail hiển thị mục Database active; bấm "Màn hình" quay lại designer của project với tab Màn hình.
3. Sau khi rời trang Database rồi mở lại designer, tab đã persist không phải `database` và designer không lỗi.
4. Mở trực tiếp URL khi chưa đăng nhập → chuyển đến trang login, đăng nhập xong quay lại đúng URL; user không phải thành viên → trang báo lỗi quyền, không có dữ liệu.

Danh sách
5. GET list trả `{ items, total, offset, limit }`, mặc định `limit=20`, `limit=101` → 400; thứ tự `name asc, id asc` ổn định giữa các trang.
6. `q=abc` khớp không phân biệt hoa thường trên name, host, databaseName; đổi search về trang 1.
7. Project chưa có connection: hiển thị empty state; nút "Thêm kết nối" chỉ có với quyền ADMIN.
8. Lỗi tải danh sách hiển thị `ErrorBanner` và nút thử lại gọi lại API.
9. Row có `lastTestStatus=null` hiển thị "Chưa kiểm tra"; đang test hiển thị "Đang kiểm tra" và nút test dòng bị vô hiệu; không có chữ online/offline/"Đang kết nối".
10. User VIEW thấy danh sách nhưng không thấy nút thêm/test/sửa/xóa; API ghi của user VIEW/EDIT trả 403.

Form
11. Tên rỗng/chỉ khoảng trắng → lỗi inline; 151 ký tự → lỗi; "  A  " lưu thành "A".
12. Tên "Line DB" đã có trong project, tạo "line db" → 409 `DATABASE_CONNECTION_NAME_TAKEN`, lỗi hiển thị ở field name; cùng tên ở project khác → 201.
13. Host chấp nhận `db-01`, `10.0.0.5`, `192.168.1.10`, `localhost`, `fe80::1`; từ chối `http://db`, `db/x`, `db:5432`, `user@db`, `a b` ở cả FE và BE (400).
14. Port `0`, `65536`, `1.5`, rỗng → lỗi; tạo mới loại PostgreSQL mặc định 5432.
15. Đổi PostgreSQL→MySQL khi port 5432 → port 3306; khi port 6000 → giữ 6000.
16. Sửa connection: ô password trống, hint "Đã lưu mật khẩu…" hiện khi `hasPassword`; lưu không nhập password → payload PATCH không có key `password`, credentials cũ vẫn dùng được khi test.
17. PATCH `password: ""` → 400. Tạo mới thiếu password → lỗi inline/400.
18. Password có khoảng trắng đầu/cuối được gửi nguyên vẹn; nút hiện/ẩn đổi `type` và `aria-pressed`.
19. Sau khi đóng form, mở lại cùng/khác connection: ô password trống; localStorage/sessionStorage/URL không chứa password.
20. Bật TLS → "Xác minh chứng chỉ" bật sẵn; tắt TLS → ô xác minh vô hiệu, payload `tlsVerifyCertificate: true`.
21. Connect timeout mặc định 10 giây, 0,5 s hoặc 61 s → lỗi; nằm trong phần Nâng cao.
22. Lưu khi chưa test hoặc test thất bại thành công; lưu không gọi endpoint test; test không gọi POST/PATCH.
23. Đang test thì nút Test bị vô hiệu; sửa host trong lúc test → kết quả cũ về không được hiển thị cho cấu hình mới.
24. Test thất bại hoặc lưu lỗi không làm mất giá trị đã nhập.
25. Form bẩn: bấm Hủy/Esc/overlay → hỏi xác nhận; form sạch đóng ngay.

API / backend
26. Response list/detail/create/update không có `password`, `encryptedPassword`, `nameKey`, `configVersion`, `encryptionVersion`.
27. Sau create, cột `encrypted_password` khác plaintext; hai lần mã hóa cùng password cho ciphertext khác nhau; giải mã đúng; ciphertext chép sang dòng khác giải mã thất bại.
28. Draft test không tạo record (count không đổi) và trả 200 `{ success, testedAt, durationMs, errorCode?, message }`.
29. Saved test không override cập nhật `lastTest*`; saved test có override (không password) dùng password đã lưu, không cập nhật `lastTest*` và không đổi cấu hình.
30. Saved test bắt đầu với `configVersion=1`, connection bị sửa trong lúc test (version 2) → `lastTest*` không bị ghi đè; connection bị xóa trong lúc test → không lỗi.
31. Sửa host → `configVersion` tăng, `lastTest*` về null; chỉ sửa name → giữ `lastTest*`.
32. Connection của project B gọi qua route project A (GET/PATCH/DELETE/test) → 404; không token → 401.
33. Sai credentials → 200 `success:false, errorCode:'AUTH_FAILED'`; message không chứa host, username, password hay text gốc của driver.
34. Mapping mã lỗi của mỗi adapter theo FR-G10 được unit test với lỗi giả lập có code driver.
35. Thành công, thất bại, connect timeout và test timeout đều gọi close/destroy client đúng một lần; kết nối resolve muộn sau timeout vẫn bị đóng.
36. Test thứ 3 đồng thời của cùng project → 429 `DATABASE_TEST_BUSY`.
37. Không có khóa: create/test → 503 `DATABASE_CREDENTIALS_KEY_MISSING`, list/delete vẫn 200; khóa sai độ dài → app báo lỗi khi khởi động.
38. Xóa project → các connection của project bị xóa theo (cascade).
39. Không có test tự động khi mở trang, lưu hay khởi động backend (không có call adapter trong các luồng đó).

Kiểm tra bàn giao
40. Backend: `pnpm prisma:generate`, `pnpm build`, `pnpm test` pass; FE: `npm run validate`, `npm test`, `npm run build` pass. Migration không được chạy trên DB chưa xác định; báo rõ trạng thái.
41. Báo cáo bàn giao nêu rõ loại database nào đã/chưa xác minh với server thật; test mock không được coi là bằng chứng kết nối thật.

## 6. Test matrix (mục K)

Backend (Jest, mock Prisma và adapter/driver):
- `database-connections.service.spec.ts`: CRUD; trùng tên cùng project (409) / khác project (OK); cross-project 404; response không có field bí mật; create/update gọi mã hóa; update không password giữ ciphertext; tăng `configVersion` đúng field; draft test không ghi DB; saved test cập nhật có điều kiện version; override không cập nhật lastTest*, dùng password lưu khi thiếu.
- DTO validation (class-validator trực tiếp hoặc e2e qua ValidationPipe): host/port/type/required/độ dài/`password: ""`/field lạ.
- `database-credentials.service.spec.ts`: round-trip, IV ngẫu nhiên, AAD mismatch, khóa thiếu/sai định dạng.
- `database-connection-test.service.spec.ts`: timeout connect, timeout tổng, cleanup có giới hạn, kết nối resolve muộn bị đóng, giới hạn đồng thời, phân loại lỗi chung.
- Mỗi adapter spec: mapping TLS → option driver; mapping code lỗi; close gọi trong success/failure.
- Guard: route dùng `@ProjectAccess` đúng mức (VIEW/ADMIN) — kiểm qua metadata hoặc e2e nếu môi trường có DB.

Frontend (Vitest + Testing Library, mock `../services`):
- Mapper: payload tạo/sửa, omit password trống, TLS off, override.
- Schema: validation host/port/name/timeout.
- Form: port mặc định & đổi type; pending/success/failure Test; kết quả cũ bị bỏ khi fingerprint đổi; không test trùng; hint hasPassword; dirty-close confirm.
- Hooks: mutation invalidate đúng `lists(projectId)`, không đụng project khác.
- Sidebar: mục Database đứng ngay sau Truyền thông, là nút điều hướng riêng.

## 7. Out of Scope

SQL editor/chạy SQL người dùng; datasets, query parameters, widget binding; browse schema/table, preview dữ liệu; scheduler/polling/truy vấn nền; connection pool runtime; tích hợp Start/Stop; thay đổi OPC UA/datasources/bảng `datasources`; Windows Integrated/Azure AD/Kerberos auth; SQL Server named instance (`host\INSTANCE`) và kết nối qua browser service; upload CA/client certificate; đổi password thành rỗng; allowlist host cho database ngoài; xoay vòng khóa mã hóa (re-encrypt); giới hạn đồng thời phân tán giữa nhiều instance backend; đổi icon mục "Biến".

## 8. Assumptions cần design review xác nhận

- D4 (ADMIN cho thao tác ghi/test) — nếu muốn thành viên EDIT cũng được cấu hình, chỉ cần đổi decorator và điều kiện `canManage` ở FE.
- D11 (khóa không bắt buộc khi boot) — thay thế là bắt buộc khóa ở mọi môi trường, sẽ chặn khởi động các bản cài hiện có.
- D13 (`TEST_TIMEOUT`) và D14 (không lưu message lỗi) là bổ sung/thu hẹp nhỏ so với danh sách field trong spec.
- FR-B3 (rail trên trang Database) suy ra từ yêu cầu "giữ đúng active state"; cách dựng layout cụ thể do design quyết định.
