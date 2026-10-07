# Tài liệu Thiết kế Database V1 - FINE Designer (Web SCADA / HMI Designer)

Hệ thống lưu trữ và quản lý cấu hình cho nền tảng thiết kế SCADA/HMI trên nền Web.

---

## 1. Tổng quan kiến trúc dữ liệu

- **Hệ quản trị cơ sở dữ liệu**: PostgreSQL (v13+)
- **Định danh khóa chính (Primary Key)**: `UUID` chuẩn (sinh tự động qua hàm `gen_random_uuid()`), chống lộ số lượng thực thể, hỗ trợ phân tán dữ liệu và tích hợp đa hệ thống không xung đột ID.
- **Thời gian (Timestamps)**: `TIMESTAMPTZ` (Timestamp with Time Zone), đảm bảo độ chính xác tuyệt đối theo giờ chuẩn quốc tế UTC đối với các hệ thống SCADA trải dài nhiều múi giờ nhà máy.
- **Cấu hình động (Dynamic Configuration)**: Sử dụng kiểu dữ liệu `JSONB` cho phép lưu trữ cấu hình linh hoạt (kèm chỉ mục GIN hỗ trợ tìm kiếm nhanh bên trong cấu hình JSON).
- **Tự động cập nhật thời gian**: Toàn bộ các bảng có trường `updated_at` đều được gắn trigger function `update_updated_at_column()` để tự động cập nhật thời điểm sửa đổi dữ liệu.

---

## 2. Chi tiết các bảng (Tables)

### 2.1. Bảng `users` (Người dùng hệ thống)
Lưu thông tin tài khoản của kỹ sư, quản trị viên và người vận hành hệ thống SCADA.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mặc định | Ý nghĩa |
| :--- | :--- | :--- | :--- | :--- |
| `id` | UUID | PK | `gen_random_uuid()` | Khóa chính duy nhất của người dùng |
| `username` | VARCHAR(100) | NOT NULL, UNIQUE | | Tên đăng nhập và định danh duy nhất của tài khoản |
| `password_hash` | TEXT | NOT NULL | | Mật khẩu đã được mã hóa an toàn (bcrypt/argon2) |
| `display_name` | VARCHAR(150) | | NULL | Tên hiển thị người dùng (họ và tên) |
| `role` | VARCHAR(50) | NOT NULL, FK -> `roles(code)` | `'VIEWER'` | Mã vai trò động của người dùng (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`) |
| `status` | VARCHAR(50) | NOT NULL | `'ACTIVE'` | Trạng thái tài khoản (`ACTIVE`, `INACTIVE`, `SUSPENDED`) |
| `created_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm tạo tài khoản |
| `updated_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm cập nhật tài khoản gần nhất |

---

### 2.1a. Các bảng RBAC `roles`, `permissions`, `role_permissions`

Hệ thống dùng ma trận RBAC động. `roles.code` là mã ổn định được gán vào `users.role`; `permissions.code` là contract dùng trong authorization guard; `role_permissions` là bảng nối nhiều-nhiều.

| Bảng | Cột chính | Ràng buộc và ý nghĩa |
| :--- | :--- | :--- |
| `roles` | `id` UUID PK, `code` VARCHAR(50), `name` VARCHAR(100), `description`, `is_system`, timestamps | `code` UNIQUE; role hệ thống được đánh dấu để UI nhận biết |
| `permissions` | `id` UUID PK, `code` VARCHAR(100), `name` VARCHAR(150), `description`, `group`, `is_system`, timestamps | `code` UNIQUE theo dạng `module.action`; `group` phục vụ nhóm hiển thị |
| `role_permissions` | `role_id`, `permission_id`, `created_at` | PK ghép; cả hai FK `ON DELETE CASCADE`; có index theo `permission_id` |

Migration backfill tạo bốn role `ADMIN`, `ENGINEER`, `OPERATOR`, `VIEWER`, chuyển giá trị enum hiện hữu của `users.role` sang `VARCHAR(50)`, seed permission nền tảng rồi mới thêm foreign key. `ADMIN` luôn có toàn quyền, tự động nhận permission mới và không thể bị thu hồi permission qua API.

`ENGINEER` có `projects.create` và `designer.access`; danh sách và thao tác project vẫn bị giới hạn bởi ownership/membership. `OPERATOR` không có quyền Designer và effective project permission luôn bị giới hạn tối đa `VIEW`, kể cả khi dữ liệu membership bị cấu hình cao hơn. Trên danh sách project, Operator chỉ mở được runtime của project đã xuất bản.

Quyền RBAC toàn hệ thống không thay thế `project_members.permission`: người dùng vẫn phải có quyền thành viên phù hợp khi truy cập tài nguyên trong từng project.

---

### 2.2. Bảng `projects` (Dự án SCADA / HMI)
Đại diện cho một không gian làm việc hoặc một dây chuyền / nhà máy cụ thể được giám sát.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mặc định | Ý nghĩa |
| :--- | :--- | :--- | :--- | :--- |
| `id` | UUID | PK | `gen_random_uuid()` | Khóa chính duy nhất của dự án |
| `code` | VARCHAR(50) | NOT NULL, UNIQUE | `PRJ-` + sequence 6 chữ số | Mã dự án ổn định, dễ đọc (Ví dụ: `PRJ-000001`) |
| `name` | VARCHAR(200) | NOT NULL | | Tên dự án (Ví dụ: "Smart Factory Line") |
| `description` | TEXT | | NULL | Mô tả chi tiết dự án |
| `thumbnail_url` | VARCHAR(2048) | | NULL | URL hoặc đường dẫn ảnh đại diện của dự án |
| `owner_id` | UUID | NOT NULL, FK -> `users(id)` | | Khóa ngoại người sở hữu dự án (`ON DELETE RESTRICT`) |
| `status` | `ProjectStatus` | NOT NULL | `'STOPPED'` | Trạng thái vận hành dự án (`STOPPED`, `RUNNING`) |
| `published_at` | TIMESTAMPTZ | | NULL | Thời điểm xuất bản gần nhất; NULL nghĩa là dự án chưa xuất bản |
| `screen_width` | INTEGER | NOT NULL, CHECK 1–16384 | `1920` | Chiều rộng chuẩn áp dụng cho mọi màn hình của dự án |
| `screen_height` | INTEGER | NOT NULL, CHECK 1–16384 | `1080` | Chiều cao chuẩn áp dụng cho mọi màn hình của dự án |
| `runtime_auth_mode` | VARCHAR(20) | NOT NULL, CHECK `DESIGNER`/`PROJECT`/`PUBLIC` | `'DESIGNER'` | Ai được mở runtime: tài khoản designer có quyền dự án, tài khoản runtime riêng của dự án, hoặc công khai (đăng nhập tùy chọn) |
| `runtime_allow_register` | BOOLEAN | NOT NULL | `false` | Cho phép tự đăng ký tài khoản runtime (tài khoản mới ở trạng thái `PENDING`) |
| `runtime_default_role_id` | UUID | FK -> `project_runtime_roles(id)` | NULL | Role của tài khoản tự đăng ký (`ON DELETE SET NULL`); NULL = role đầu tiên theo `sort_order` |
| `created_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm khởi tạo dự án |
| `updated_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm cập nhật dự án gần nhất |

Số lượng màn hình và tags không được lưu lặp trên `projects`: chúng được tổng hợp từ `screens` và `tags.project_id` khi truy vấn API.

`published_at` và runtime trỏ tới lần xuất bản gần nhất. Các chỉnh sửa sau đó không làm mất bản runtime; chỉ lần xuất bản tiếp theo mới tạo snapshot mới và thay nội dung runtime.

### 2.3. Bảng `project_publications` (Phiên bản runtime)

Mỗi lần xuất bản tạo một snapshot JSONB bất biến của màn hình, widget, binding/action, bản dịch và project code. `sequence` tăng đơn điệu trong từng project; tên phiên bản được sinh từ `1.0.0`, sau đó tăng patch (`1.0.1`, `1.0.2`, ...). Cặp `(project_id, sequence)` và `(project_id, version)` là duy nhất. Xóa project sẽ `CASCADE` xóa lịch sử xuất bản.

Từ migration 024, mỗi phiên bản đồng thời là một build job của bộ FE Runtime:

| Cột | Ý nghĩa |
| --- | --- |
| `status` | `QUEUED` → `BUILDING` → `READY` \| `FAILED`. `LEGACY`: phiên bản xuất bản trước khi có build Runtime (backfill cho dữ liệu cũ), vẫn được phục vụ bằng Runtime template dùng chung. CHECK constraint giới hạn 5 giá trị này. |
| `activate_on_ready` | Kích hoạt khi build `READY`. Bị xóa khi có lần xuất bản mới hơn hoặc rollback, để job cũ không ghi đè phiên bản đang chạy. |
| `build_attempts`, `build_error` | Số lần chạy và lỗi build (đã loại bỏ đường dẫn máy chủ). |
| `build_queued_at`, `build_started_at`, `build_finished_at` | Thời điểm của job. |
| `build_lease_until`, `build_worker` | Lease của worker đang build; lease hết hạn (server dừng) thì job được xếp lại hoặc chuyển `FAILED` sau lần thử cuối. |
| `runtime_version`, `artifact_checksum`, `artifact_size` | Phiên bản Runtime đã dùng, sha256 của `manifest.json` và dung lượng gói. |
| `package_data` | Dữ liệu chốt cùng snapshot để build/xuất gói (tag, tên kết nối, vai trò runtime, metadata asset). Không bao giờ trả cho runtime; không chứa credential, tài khoản hay thành viên. |

`projects.active_publication_id` chỉ trỏ tới phiên bản `READY`/`LEGACY`; khi null, runtime dùng phiên bản `READY`/`LEGACY` mới nhất. Index `idx_project_publications_status_queued (status, build_queued_at)` phục vụ worker lấy job. Tệp build nằm ngoài database: `<RELEASE_STORAGE_DIR>/<project_id>/<publication_id>/`.

> **Quy tắc xóa (ON DELETE RESTRICT)**: Khi một tài khoản người dùng bị xóa, nếu người đó vẫn đang sở hữu dự án thì PostgreSQL sẽ chặn lệnh xóa để bảo vệ dự án SCADA không bị mất mát dữ liệu vô ý. Quản trị viên cần chuyển quyền sở hữu dự án sang người khác trước khi xóa tài khoản.

#### 2.2.1. Bảng `project_languages` (Ngôn ngữ dự án)

Mỗi project có ít nhất một locale; migration 014 backfill `vi` (`Tiếng Việt`) làm mặc định, sau đó migration 015 bổ sung `en`, `zh-TW`, `zh-CN` cùng các source translation row lấy từ config widget hiện có. Project tạo mới được cấu hình sẵn bốn locale `vi`, `en`, `zh-TW`, `zh-CN`, trong đó `vi` là ngôn ngữ nguồn mặc định.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mặc định | Ý nghĩa |
| :--- | :--- | :--- | :--- | :--- |
| `id` | UUID | PK | `gen_random_uuid()` | Khóa chính |
| `project_id` | UUID | NOT NULL, FK -> `projects(id)` | | Project sở hữu (`ON DELETE CASCADE`) |
| `locale` | VARCHAR(35) | NOT NULL | | Mã locale BCP 47 |
| `display_name` | VARCHAR(100) | NOT NULL | | Tên ngôn ngữ hiển thị |
| `is_default` | BOOLEAN | NOT NULL | `false` | Locale nguồn/mặc định của project |
| `created_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm tạo |
| `updated_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm cập nhật |

`UNIQUE (project_id, locale)` chống locale trùng; partial unique index trên `project_id WHERE is_default = true` đảm bảo tối đa một ngôn ngữ mặc định.

#### 2.2.2. Bảng `widget_translations` (Bản dịch thuộc tính widget)

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mặc định | Ý nghĩa |
| :--- | :--- | :--- | :--- | :--- |
| `id` | UUID | PK | `gen_random_uuid()` | Khóa chính |
| `project_id` | UUID | NOT NULL, FK ghép | | Project của locale |
| `widget_id` | UUID | NOT NULL, FK -> `widgets(id)` | | Widget được dịch (`ON DELETE CASCADE`) |
| `property` | VARCHAR(500) | NOT NULL | | Đường dẫn config như `text`, `items.0.label` |
| `locale` | VARCHAR(35) | NOT NULL, FK ghép | | Tham chiếu `(project_id, locale)` của `project_languages` |
| `value` | TEXT | NOT NULL | | Giá trị đã dịch |
| `status` | `TranslationStatus` | NOT NULL | `MANUAL` | `SOURCE`, `AI`, `MANUAL` hoặc `STALE` |
| `source_value` | TEXT | NOT NULL | | Snapshot nguồn dùng phát hiện bản dịch stale |
| `created_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm tạo |
| `updated_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm cập nhật |

`UNIQUE (widget_id, property, locale)` đảm bảo một giá trị cho mỗi thuộc tính/locale. Trigger `widget_translations_validate_project` chặn `project_id` không khớp chuỗi widget → screen → project. Xóa widget, project hoặc project language sẽ cascade bản dịch liên quan.

---

### 2.3. Bảng `project_members` (Thành viên tham gia dự án)
Phân quyền truy cập và chỉnh sửa dự án cho từng người dùng.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mặc định | Ý nghĩa |
| :--- | :--- | :--- | :--- | :--- |
| `id` | UUID | PK | `gen_random_uuid()` | Khóa chính bản ghi thành viên |
| `project_id` | UUID | NOT NULL, FK -> `projects(id)` | | Khóa ngoại dự án (`ON DELETE CASCADE`) |
| `user_id` | UUID | NOT NULL, FK -> `users(id)` | | Khóa ngoại người dùng (`ON DELETE CASCADE`) |
| `permission` | VARCHAR(50) | NOT NULL, CHECK in ('VIEW', 'EDIT', 'ADMIN') | | Quyền hạn: `VIEW` (xem), `EDIT` (chỉnh sửa thiết kế), `ADMIN` (quản trị toàn diện) |
| `created_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm người dùng được thêm vào dự án |

- **Ràng buộc duy nhất**: `UNIQUE (project_id, user_id)` tránh gán quyền trùng lặp.

---

### 2.4. Bảng `datasources` (Kết nối dùng chung)
Kết nối (OPC UA, simulator, ...) là tài nguyên toàn hệ thống, không thuộc project nào (migration 019 đã bỏ `gateways` và `project_datasources`). Backend giữ một phiên OPC UA dùng chung cho mỗi kết nối. Chỉ ADMIN hoặc role có quyền `connections.manage` được tạo/sửa/xóa kết nối.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mặc định | Ý nghĩa |
| :--- | :--- | :--- | :--- | :--- |
| `id` | UUID | PK | `gen_random_uuid()` | Khóa chính của kết nối |
| `external_id` | VARCHAR(255) | NOT NULL | | Mã định danh ngoài của kết nối |
| `name` | VARCHAR(200) | NOT NULL | | Tên kết nối, duy nhất toàn hệ thống (kiểm tra ở service) |
| `type` | VARCHAR(50) | NOT NULL | | Giao thức/loại driver (OPC_UA, SIMULATOR, MODBUS_TCP, MQTT,...) |
| `status` | VARCHAR(50) | NOT NULL | `'ACTIVE'` | Trạng thái của kết nối |
| `config` | JSONB | NOT NULL | `'{}'::jsonb` | Tham số kết nối: endpoint (duy nhất toàn hệ thống), security, xác thực,... |
| `created_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm tạo kết nối |
| `updated_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm cập nhật gần nhất |

- **Xóa kết nối**: `ON DELETE CASCADE` xuống `tags` của mọi project, rồi tiếp tục xuống `widget_bindings` của các tag đó.

---

### 2.6. Bảng `tags` (Biến truyền thông SCADA)
Từng biến số/điểm dữ liệu cần giám sát hoặc điều khiển từ PLC/Sensor.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mặc định | Ý nghĩa |
| :--- | :--- | :--- | :--- | :--- |
| `id` | UUID | PK | `gen_random_uuid()` | Khóa chính của Tag |
| `project_id` | UUID | NOT NULL, FK -> `projects(id)` | | Project sở hữu biến (`ON DELETE CASCADE`); biến không dùng chung giữa các project |
| `datasource_id` | UUID | NOT NULL, FK -> `datasources(id)` | | Thuộc nguồn dữ liệu nào (`ON DELETE CASCADE`) |
| `external_id` | VARCHAR(512) | NOT NULL | | Tag ID / OPC UA Variable NodeID định danh từ Gateway |
| `name` | VARCHAR(200) | NOT NULL | | Tên gợi nhớ của Tag (Ví dụ: "MotorSpeed", "MotorRunning") |
| `address` | VARCHAR(512) | NOT NULL | | Địa chỉ ô nhớ vật lý/logic hoặc OPC UA NodeID (Ví dụ: `ns=2;s=Machine.Temperature`) |
| `data_type` | VARCHAR(50) | NOT NULL | | Kiểu dữ liệu công nghiệp (`BOOL`, `INT`, `FLOAT`, `DOUBLE`, `STRING`) |
| `access` | VARCHAR(50) | NOT NULL, CHECK in ('READ', 'WRITE', 'READ_WRITE') | | Quyền truy cập biến: chỉ đọc, chỉ ghi, hoặc đọc/ghi |
| `unit` | VARCHAR(50) | | NULL | Đơn vị đo lường (Ví dụ: `RPM`, `°C`, `bar`, `pcs`) |
| `config` | JSONB | NOT NULL | `'{}'::jsonb` | Giới hạn Min, Max, tỉ lệ Scale, cấu hình làm tròn, Deadband |
| `created_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm tạo Tag |
| `updated_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm cập nhật Tag |

- **Ràng buộc duy nhất**: `uq_tags_project_datasource_external_id` = `UNIQUE (project_id, datasource_id, external_id)`: mỗi project tạo một biến cho một NodeId trên một kết nối; hai project có thể cùng tạo biến cho cùng NodeId.

---

### 2.7. Bảng `screens` (Màn hình thiết kế HMI / SCADA)
Các trang màn hình tổng quan, trang chi tiết hoặc cửa sổ popup điều khiển. `width` và `height` được đồng bộ theo kích thước chuẩn của project; chúng được giữ trên bảng này để tương thích với document thiết kế hiện tại.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mặc định | Ý nghĩa |
| :--- | :--- | :--- | :--- | :--- |
| `id` | UUID | PK | `gen_random_uuid()` | Khóa chính của màn hình |
| `project_id` | UUID | NOT NULL, FK -> `projects(id)` | | Thuộc dự án nào (`ON DELETE CASCADE`) |
| `name` | VARCHAR(200) | NOT NULL | | Tên màn hình (Ví dụ: "Main Dashboard", "Machine Details") |
| `type` | VARCHAR(50) | NOT NULL, CHECK in ('PAGE', 'POPUP') | `'PAGE'` | Loại màn hình: `PAGE` (toàn màn hình) hoặc `POPUP` (hộp thoại nổi) |
| `width` | INTEGER | NOT NULL | `1920` | Chiều rộng canvas thiết kế (pixels) |
| `height` | INTEGER | NOT NULL | `1080` | Chiều cao canvas thiết kế (pixels) |
| `is_startup` | BOOLEAN | NOT NULL | `false` | Đánh dấu màn hình khởi động mặc định khi mở dự án |
| `background` | VARCHAR(100) | | NULL | Màu nền (mã hex `#1E1E24`) hoặc URL ảnh nền |
| `config` | JSONB | NOT NULL | `'{}'::jsonb` | Tùy chọn lưới: grid_size, snap_to_grid, refresh_rate_ms,... |
| `design_version` | INTEGER | NOT NULL, CHECK > 0 | `1` | Số revision tăng dần sau mỗi lần sửa/lưu; hệ thống dùng last-write-wins và không từ chối bản lưu dựa trên revision cũ |
| `created_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm tạo màn hình |
| `updated_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm cập nhật màn hình |

- **Chỉ mục bán phần duy nhất (Partial Unique Index)**:
  `CREATE UNIQUE INDEX idx_screens_project_startup ON screens (project_id) WHERE is_startup = true;`
  -> Đảm bảo ở cấp cơ sở dữ liệu: Mỗi dự án chỉ có tối đa duy nhất 1 màn hình `is_startup = true`.

---

### 2.8. Bảng `widget_definitions` (Catalog loại Widget)
Định nghĩa thư viện Widget dùng chung cho Designer. Admin có thể bổ sung loại custom hoặc tắt loại không còn cho phép tạo mới mà không làm mất các instance đang sử dụng.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mặc định | Ý nghĩa |
| :--- | :--- | :--- | :--- | :--- |
| `type` | VARCHAR(100) | PK | | Mã loại ổn định (`TEXT`, `GAUGE`, `MOTOR`,...) |
| `name` | VARCHAR(150) | NOT NULL | | Tên hiển thị trong Widget Library |
| `category` | VARCHAR(50) | NOT NULL | | Nhóm `BASIC`, `DISPLAY`, `CONTROL`, `NAVIGATION`, `DATA`, `INDUSTRIAL`, `LAYOUT`, `CUSTOM` |
| `description` | TEXT | | NULL | Mô tả chức năng |
| `icon` | VARCHAR(100) | | NULL | Tên icon phía frontend |
| `default_width` | DOUBLE PRECISION | NOT NULL, > 0 | `100` | Chiều rộng mặc định khi kéo vào Canvas |
| `default_height` | DOUBLE PRECISION | NOT NULL, > 0 | `100` | Chiều cao mặc định khi kéo vào Canvas |
| `default_config` | JSONB | NOT NULL | `'{}'::jsonb` | Properties mặc định của loại Widget (xem ghi chú bên dưới) |
| `property_schema` | JSONB | NOT NULL | `'{}'::jsonb` | Metadata để Inspector dựng Design, Binding, Actions và States |
| `is_active` | BOOLEAN | NOT NULL | `true` | Có cho phép tạo instance mới hay không |
| `sort_order` | INTEGER | NOT NULL, >= 0 | `0` | Thứ tự trong Widget Library |
| `created_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm tạo |
| `updated_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm cập nhật |

- `default_config` chỉ được merge vào config khi tạo widget qua `POST /widgets` (và khi đổi `type` qua `PATCH /widgets/:id`) và khi AI agent tạo widget. `PUT /screens/:id/design` lưu nguyên config do Designer gửi (palette FE đã chứa giá trị mặc định), nên key người dùng xoá không bị chèn lại.
- Migration `026_widget_catalog_radio_and_default_cleanup.sql` thêm `RADIO` (giữ cho màn hình cũ) và `CHECKBOX_GROUP`, đồng bộ `CHECKBOX`/`CHART` với palette và bỏ các key mặc định rò hoặc không renderer nào đọc (`TEXT.color`, `ICON.icon`/`color`, `TAG_TABLE.pageSize`, `DATETIME.format`, `REALTIME_TREND.refreshRateMs`, `ALARM_LIST.showAcknowledged`). `widgets.config` đã lưu không bị sửa.

---

### 2.9. Bảng `widgets` (Phần tử giao diện đồ họa)
Các linh kiện hiển thị trên canvas như đèn LED báo trạng thái, đồng hồ kim Gauge, nhãn chữ Text, bình chứa Tank, nút bấm,...

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mặc định | Ý nghĩa |
| :--- | :--- | :--- | :--- | :--- |
| `id` | UUID | PK | `gen_random_uuid()` | Khóa chính của Widget |
| `screen_id` | UUID | NOT NULL, FK -> `screens(id)` | | Đặt trên màn hình nào (`ON DELETE CASCADE`) |
| `type` | VARCHAR(100) | NOT NULL, FK -> `widget_definitions(type)` | | Loại widget; `ON DELETE RESTRICT`, `ON UPDATE CASCADE` |
| `name` | VARCHAR(200) | NOT NULL | | Tên định danh widget trên màn hình |
| `parent_widget_id` | UUID | FK -> `widgets(id)` | NULL | Group/Panel cha; xóa cha sẽ đưa con về root bằng `ON DELETE SET NULL` |
| `x` | DOUBLE PRECISION | NOT NULL | `0` | Tọa độ X trên canvas (pixels) |
| `y` | DOUBLE PRECISION | NOT NULL | `0` | Tọa độ Y trên canvas (pixels) |
| `width` | DOUBLE PRECISION | NOT NULL | `100` | Chiều rộng widget (pixels) |
| `height` | DOUBLE PRECISION | NOT NULL | `100` | Chiều cao widget (pixels) |
| `rotation` | DOUBLE PRECISION | NOT NULL | `0` | Góc xoay theo độ |
| `z_index` | INTEGER | NOT NULL | `0` | Thứ tự hiển thị lớp đè (layer z-order) |
| `visible` | BOOLEAN | NOT NULL | `true` | Có hiển thị trong runtime hay không |
| `locked` | BOOLEAN | NOT NULL | `false` | Khóa thao tác trên Canvas Designer |
| `config` | JSONB | NOT NULL | `'{}'::jsonb` | Thuộc tính styling: màu sắc, font chữ, viền, bán kính bo góc, vạch chia gauge,... |
| `created_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm tạo widget |
| `updated_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm cập nhật widget |

---

### 2.10. Bảng `widget_bindings` (Liên kết thuộc tính Widget với Tag SCADA)
Ánh xạ dữ liệu thời gian thực từ PLC Tag vào thuộc tính hiển thị của Widget.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mặc định | Ý nghĩa |
| :--- | :--- | :--- | :--- | :--- |
| `id` | UUID | PK | `gen_random_uuid()` | Khóa chính của liên kết |
| `widget_id` | UUID | NOT NULL, FK -> `widgets(id)` | | Widget nhận liên kết (`ON DELETE CASCADE`) |
| `tag_id` | UUID | NOT NULL, FK -> `tags(id)` | | Tag truyền thông được gán (`ON DELETE CASCADE`) |
| `property` | VARCHAR(100) | NOT NULL | | Tên thuộc tính được liên kết (Ví dụ: `value`, `color`, `visible`, `opacity`) |
| `binding_type` | VARCHAR(50) | NOT NULL | `'READ'` | Cơ chế liên kết: `READ` (nhận dữ liệu từ PLC), `WRITE` (ghi giá trị xuống PLC), `TWO_WAY` |
| `config` | JSONB | NOT NULL | `'{}'::jsonb` | Biến đổi công thức (transform formula, scale, mapping true/false color) |
| `created_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm tạo binding |
| `updated_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm cập nhật binding |

- **Ràng buộc duy nhất**: `UNIQUE (widget_id, property)` đảm bảo mỗi thuộc tính của 1 widget chỉ liên kết với 1 nguồn tag tại một thời điểm.

---

### 2.11. Bảng `widget_actions` (Sự kiện tương tác và hành động trên Widget)
Quy định hành vi khi người dùng tương tác trên Widget (Click, Nhấn, Thả, Giá trị thay đổi).

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mặc định | Ý nghĩa |
| :--- | :--- | :--- | :--- | :--- |
| `id` | UUID | PK | `gen_random_uuid()` | Khóa chính của hành động |
| `widget_id` | UUID | NOT NULL, FK -> `widgets(id)` | | Widget phát sinh sự kiện (`ON DELETE CASCADE`) |
| `event` | VARCHAR(50) | NOT NULL | | Sự kiện kích hoạt (`click`, `press`, `release`, `value_change`) |
| `action_type` | VARCHAR(100) | NOT NULL | | Loại hành động thực thi (`write_tag`, `navigate_screen`, `open_popup`, `close_popup`) |
| `target` | VARCHAR(255) | | NULL | Đối tượng mục tiêu (Tag ID nếu write_tag, Screen ID nếu chuyển màn hình) |
| `config` | JSONB | NOT NULL | `'{}'::jsonb` | Tham số hành động (giá trị ghi, hiệu ứng chuyển cảnh, xác nhận mật khẩu trước khi thao tác) |
| `created_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm tạo action |
| `updated_at` | TIMESTAMPTZ | NOT NULL | `CURRENT_TIMESTAMP` | Thời điểm cập nhật action |

---

## 3. Danh mục chỉ mục (Indexes) & Tối ưu hiệu năng truy vấn

1. **Khóa ngoại (Foreign Keys Index)**:
   - `idx_projects_owner_id` trên `projects(owner_id)`
   - `idx_project_members_project_id` trên `project_members(project_id)`
   - `idx_project_members_user_id` trên `project_members(user_id)`
   - `idx_project_languages_project_id` trên `project_languages(project_id)`
   - `idx_widget_translations_project_locale` trên `widget_translations(project_id, locale)`
   - `idx_widget_translations_widget_id` trên `widget_translations(widget_id)`
   - `idx_tags_project_id` trên `tags(project_id)`
   - `idx_tags_project_datasource_name` trên `tags(project_id, datasource_id, name, id)` phục vụ phân trang danh sách biến theo kết nối
   - `idx_tags_datasource_id` ON `tags(datasource_id)`
   - `idx_screens_project_id` ON `screens(project_id)`
   - `idx_widget_definitions_category_sort` ON `widget_definitions(category, sort_order)`
   - `idx_widgets_screen_id` ON `widgets(screen_id)`
   - `idx_widgets_parent_widget_id` ON `widgets(parent_widget_id)`
   - `idx_widget_bindings_widget_id` ON `widget_bindings(widget_id)`
   - `idx_widget_bindings_tag_id` ON `widget_bindings(tag_id)`
   - `idx_widget_actions_widget_id` ON `widget_actions(widget_id)`

2. **Chỉ mục tìm kiếm, trạng thái & định danh (Search, Status & External ID)**:
   - `projects_code_key` là unique index trên `projects(code)`
   - `idx_projects_status` trên `projects(status)` phục vụ bộ lọc trạng thái
   - `idx_datasources_external_id` trên `datasources(external_id)`
   - `idx_tags_external_id` trên `tags(external_id)`
   - `idx_tags_address` trên `tags(address)`
   - `idx_projects_name`, `idx_datasources_name`, `idx_tags_name`, `idx_screens_name`, `idx_widgets_name` để tối ưu autocomplete và tìm kiếm cây SCADA object tree.

3. **Chỉ mục JSONB (GIN Indexes)**:
   - `idx_widgets_config_gin` trên `widgets USING gin (config)`
   - `idx_tags_config_gin` trên `tags USING gin (config)`
   Cho phép truy vấn các trường cấu hình lồng nhau cực nhanh mà không cần quét toàn bộ bảng.

### Project code assets (migration 007)

`project_code_assets` stores reusable HTML/CSS and JavaScript modules per project.
Columns: UUID `id`, UUID `project_id` (project FK, delete cascade), `kind`
(`HTML` or `SCRIPT`), `name` (varchar 150), `source` (text), `revision`
(integer, starts at 1), `created_at` and `updated_at` (timestamptz).
The unique index `(project_id, name)` prevents duplicate names and supports project listing.
Prisma maintains `updated_at` on API updates. Revision comparisons reject stale edits.

Widgets store `htmlAssetId`, `scriptAssetId`, `scriptFunction`, and `scriptEvent`
in `config`. API validation and the `widgets_validate_code` trigger enforce project/kind
ownership. These JSON references are not foreign-key columns. A delete trigger rejects
removing referenced assets; project deletion still cascades. No existing data needs
backfilling. The migration also registers the `HTML` widget catalog entry.

HTML can also be written directly on a widget: `config.htmlSource` (string, max
100 000 characters) and `config.htmlFileName` (display name, max 150). Inline HTML
takes precedence over `htmlAssetId` and is validated by the API only (no schema change).

TEXT widgets can store a text template in `config.textTemplate`
(`{ version: 1, source, variables: [{ alias, tagId }] }`; source max 4 000 characters,
at most 50 variables). Like the code references, `tagId` values are JSON references,
not foreign keys: the API rejects tags of another project, a deleted tag stays as a
stale link (rendered as missing data), and runtime role access treats the tags as
read-only references. `textTemplate.source`
is translatable (`widget_translations.property = 'textTemplate.source'`). No schema
change or backfill; widgets without a template keep their legacy `text` and bindings.

### Project symbols (migration 020)

`project_symbols` stores reusable designer components (symbols) per project:
a group of widgets saved from the designer and inserted from the palette.
Columns: UUID `id`, UUID `project_id` (project FK, delete cascade), `name`
(varchar 150), `category` (varchar 100, nullable), `description` (text, nullable),
`definition` (JSONB `{ width, height, widgets[] }`, widget geometry relative to
the symbol's top-left corner; bindings keep their tag IDs), `revision` (integer,
starts at 1, rejects stale edits), `created_at` and `updated_at` (timestamptz).
The unique index `(project_id, name)` prevents duplicate names and supports listing.
Inserted symbols are copied into the screen as ordinary widgets; screens hold no
reference to the symbol, so deleting a symbol does not change existing screens.
No backfill: the table starts empty.

### Designer AI assistant chats (migration 022)

`agent_conversations` stores the AI assistant chats of one user on one screen
(private to that user). Columns: UUID `id`, UUID `screen_id` (screen FK, delete
cascade), UUID `user_id` (user FK, delete cascade), `title` (varchar 200, null until
the first message), `created_at` and `updated_at` (timestamptz; `updated_at` moves
on every turn). The index `(screen_id, user_id, updated_at)` serves the chat list.

`agent_messages` stores the messages of a conversation (conversation FK, delete
cascade; index `(conversation_id, created_at)`):

- `id` (UUID, no default): USER message ids are the client request ids.
- `role` (`USER` | `ASSISTANT`), `mode` (`discuss` | `design`), `content` (text).
- `status`: `RUNNING` | `DONE` | `FAILED` | `CANCELLED` for USER messages, with `error`
  (varchar 2000) on failure; ASSISTANT messages are `DONE`.
- `model` (varchar 200), `image_names` (JSONB array of file names; image data is not stored).
- Plan approval of a discussion reply: `ready_to_design`, `design_prompt`,
  `plan_id` (unique), `plan_expires_at` (30 minutes) and `plan_used_at` (single use).
- Design reply: `proposal` (JSONB operations and preview), `proposal_state`
  (`PENDING` | `APPLIED`) and `applied_at`.

No backfill: chats were not persisted before, so both tables start empty.

### Runtime accounts per project (migration 023)

Runtime (operator) accounts are separate from designer `users` and belong to one
project. All tables cascade when the project is deleted.

- `project_runtime_roles`: `project_id` (FK, cascade), `code` (varchar 50, unique per
  project), `name`, `description`, `can_write` (may write tags from runtime),
  `sort_order`. The migration backfills `VIEWER`, `OPERATOR` and `SUPERVISOR` for every
  existing project; the server creates them for new projects.
- `project_runtime_users`: `project_id` (FK, cascade), `username` (lower-case, unique
  per project), `password_hash` (bcrypt), `display_name`, `role_id` (FK, `ON DELETE
  RESTRICT`: move the accounts before deleting a role), `status` (`PENDING` |
  `ACTIVE` | `DISABLED`), `last_login_at`.
- `project_runtime_sessions` / `project_runtime_refresh_tokens`: same design as
  `auth_sessions` / `refresh_tokens` (rotating sha256-hashed refresh tokens, reuse
  revokes the session), cascading from the user and the session.

Widget visibility per role is not a column: `widgets.config.access.allowedRoleIds`
(JSON array of role ids). Missing means every role sees the widget; a list means
only those roles do. The server filters the active release per role before it
reaches the runtime.

### Database connections per project (migration 027)

External database connections belong to one project and store connection parameters and encrypted credentials for external databases (PostgreSQL, MySQL, SQL Server). Cascade-deleted when the project is deleted.

- `project_database_connections`:
  - `id` (UUID PK, default `gen_random_uuid()`)
  - `project_id` (UUID FK -> `projects(id)` ON DELETE CASCADE)
  - `name` (VARCHAR(150))
  - `name_key` (VARCHAR(150), NFKC + trimmed + lowercase unique key per project: `uq_project_database_connections_project_name_key`)
  - `type` (VARCHAR(20), CHECK `POSTGRESQL`, `MYSQL`, `SQL_SERVER`)
  - `host` (VARCHAR(253))
  - `port` (INTEGER, CHECK 1-65535)
  - `database_name` (VARCHAR(128))
  - `username` (VARCHAR(128))
  - `encrypted_password` (TEXT, AES-256-GCM encrypted using `DATABASE_CONNECTIONS_ENCRYPTION_KEY`)
  - `encryption_version` (SMALLINT, default 1)
  - `tls_enabled` (BOOLEAN, default false)
  - `tls_verify_certificate` (BOOLEAN, default true)
  - `connect_timeout_ms` (INTEGER, default 10000, CHECK 1000-60000 and multiple of 1000)
  - `config_version` (INTEGER, default 1, incremented whenever connection-affecting fields change)
  - `last_test_status` (VARCHAR(20) NULL, CHECK `SUCCESS`, `FAILED`)
  - `last_tested_at` (TIMESTAMPTZ(6) NULL)
  - `last_test_duration_ms` (INTEGER NULL)
  - `last_test_error_code` (VARCHAR(50) NULL)
  - `created_at`, `updated_at` (TIMESTAMPTZ(6))

