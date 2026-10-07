# FINE Designer - PostgreSQL Database V1

FINE Designer là nền tảng Web SCADA / HMI Designer hiện đại phục vụ việc thiết kế giao diện vận hành, thu thập và trực quan hóa dữ liệu công nghiệp.

Thư mục này chứa toàn bộ mã nguồn schema, migration, seed data và tài liệu thiết kế cơ sở dữ liệu cho dự án.

---

## 1. Cấu trúc thư mục

```
database/
├── migrations/
│   ├── 001_initial_schema.sql             # Schema migration khởi tạo
│   ├── 002_add_project_catalog_fields.sql # Mã, thumbnail và trạng thái Project
│   ├── 003_add_widget_catalog_and_properties.sql # Catalog và properties Widget
│   ├── 012_add_advanced_widget_catalog.sql # Widget controls/display/alarm nâng cao
│   ├── 013_add_screen_design_version.sql # Revision tăng dần cho document màn hình (last-write-wins)
│   ├── 014_add_project_localization.sql # Locale project và bản dịch thuộc tính Widget
│   ├── 015_backfill_project_languages.sql # Bốn locale mặc định và dữ liệu bản dịch ban đầu
│   ├── 016_add_project_publications.sql # Snapshot runtime bất biến và phiên bản tăng dần
│   ├── 004_add_project_screen_size.sql    # Kích thước màn hình chuẩn theo Project
│   ├── 005_simplify_project_status.sql    # Trạng thái Project RUNNING/STOPPED
│   └── 006_set_all_projects_stopped.sql   # Đặt trạng thái hiện tại về STOPPED
├── seeds/
│   └── 001_demo_data.sql       # Dữ liệu mẫu chuẩn (User, Project, Datasource, Tags, Screens, Widgets, Bindings, Actions)
├── docs/
│   ├── database-schema.md      # Tài liệu giải thích chi tiết bảng và trường bằng tiếng Việt
│   └── erd.md                  # Biểu đồ quan hệ thực thể (Mermaid ERD) và giải thích quan hệ
└── README.md                   # Hướng dẫn cài đặt, vận hành và kiểm tra
```

---

## 2. Các bảng trong hệ thống (13 bảng nghiệp vụ chính)

1. `users`: Người dùng, kỹ sư, quản trị viên hệ thống.
2. `projects`: Dự án SCADA/HMI đại diện cho dây chuyền, nhà máy.
3. `project_members`: Quản lý phân quyền thành viên dự án (`VIEW`, `EDIT`, `ADMIN`).
4. `project_publications`: Snapshot runtime bất biến theo phiên bản (`1.0.0`, `1.0.1`, ...).
5. `project_languages`: Danh sách locale và ngôn ngữ nguồn/mặc định của project.
6. `widget_translations`: Bản dịch theo widget/property/locale cùng trạng thái và snapshot nguồn.
7. `datasources`: Kết nối dùng chung toàn hệ thống (OPC UA, simulator, ...), không thuộc project; quản lý bằng quyền `connections.manage`.
8. `tags`: Biến thuộc một project (`project_id`), tạo từ một kết nối; xóa kết nối sẽ xóa biến và binding liên quan ở mọi project.
9. `screens`: Màn hình giao diện HMI (`PAGE` hoặc `POPUP`), hỗ trợ ràng buộc duy nhất 1 màn hình `is_startup`.
10. `widget_definitions`: Catalog loại Widget, category, kích thước và properties mặc định.
11. `widgets`: Các instance đồ họa đặt trên màn hình (LED, Gauge, Text, Tank, Button,...).
12. `widget_bindings`: Liên kết thuộc tính của Widget với Tag dữ liệu thời gian thực.
13. `widget_actions`: Định nghĩa sự kiện tương tác (click, change) và hành động (write_tag, navigate_screen, popup).

---

## 3. Hướng dẫn khởi tạo và thực thi Database

### Bước 1: Tạo Database `fine_designer`
Đăng nhập PostgreSQL và tạo database:
```bash
createdb fine_designer
# Hoặc qua psql:
# psql -c "CREATE DATABASE fine_designer;"
```

### Bước 2: Chạy Migration (Khởi tạo Schema)
```bash
psql -d fine_designer -f database/migrations/001_initial_schema.sql
psql -d fine_designer -f database/migrations/002_add_project_catalog_fields.sql
psql -d fine_designer -f database/migrations/003_add_widget_catalog_and_properties.sql
psql -d fine_designer -f database/migrations/004_add_project_screen_size.sql
psql -d fine_designer -f database/migrations/005_simplify_project_status.sql
psql -d fine_designer -f database/migrations/006_set_all_projects_stopped.sql
psql -d fine_designer -f database/migrations/007_project_code_assets.sql
psql -d fine_designer -f database/migrations/008_add_project_publication_and_opcua_node_ids.sql
psql -d fine_designer -f database/migrations/009_add_role_permissions.sql
psql -d fine_designer -f database/migrations/010_refine_system_role_permissions.sql
psql -d fine_designer -f database/migrations/011_remove_user_email.sql
psql -d fine_designer -f database/migrations/012_add_advanced_widget_catalog.sql
psql -d fine_designer -f database/migrations/013_add_screen_design_version.sql
psql -d fine_designer -f database/migrations/014_add_project_localization.sql
psql -d fine_designer -f database/migrations/015_backfill_project_languages.sql
psql -d fine_designer -f database/migrations/016_add_project_publications.sql
psql -d fine_designer -f database/migrations/016_add_language_selector_widget.sql
psql -d fine_designer -f database/migrations/017_share_datasources_across_projects.sql
psql -d fine_designer -f database/migrations/018_add_popup_widget.sql
psql -d fine_designer -f database/migrations/019_independent_datasources.sql
psql -d fine_designer -f database/migrations/020_add_project_symbols.sql
psql -d fine_designer -f database/migrations/021_screen_documents_components_releases.sql
psql -d fine_designer -f database/migrations/022_add_agent_conversations.sql
psql -d fine_designer -f database/migrations/023_add_project_runtime_auth.sql
psql -d fine_designer -f database/migrations/024_add_release_builds.sql
psql -d fine_designer -f database/migrations/025_add_tag_list_index.sql
psql -d fine_designer -f database/migrations/026_widget_catalog_radio_and_default_cleanup.sql
psql -d fine_designer -f database/migrations/027_add_project_database_connections.sql
```

### Bước 3: Chạy Seed (Nạp dữ liệu mẫu)
```bash
psql -d fine_designer -f database/seeds/001_demo_data.sql
```

Tài khoản demo local:

- `admin` / `Admin@123` — toàn quyền hệ thống.
- `engineer` / `Engineer@123` — chủ project mẫu, được quản lý và mở Designer.
- `operator` / `Operator@123` — thành viên VIEW, chỉ mở runtime khi project đã xuất bản.

Project mẫu được đặt trạng thái `RUNNING` và `published_at` sau khi toàn bộ thiết kế được seed.

---

## 4. Kiểm tra và xác thực (Validation)

### 4.1. Kiểm tra danh sách bảng
```sql
\dt
```

### 4.2. Kiểm tra dữ liệu liên kết Widget - Tag
```sql
SELECT 
    s.name AS screen_name,
    w.name AS widget_name,
    w.type AS widget_type,
    wb.property AS bound_property,
    t.name AS tag_name,
    t.data_type,
    t.unit,
    t.address
FROM widgets w
JOIN screens s ON s.id = w.screen_id
JOIN widget_bindings wb ON wb.widget_id = w.id
JOIN tags t ON t.id = wb.tag_id;
```

### 4.3. Kiểm tra hành động tương tác (Widget Actions)
```sql
SELECT 
    w.name AS widget_name,
    wa.event,
    wa.action_type,
    wa.target,
    wa.config
FROM widget_actions wa
JOIN widgets w ON w.id = wa.widget_id;
```

### 4.4. Kiểm tra cơ chế Cascade
- Xóa một Project sẽ tự động dọn dẹp Tags, Screens, Widgets, Bindings, Actions của project; kết nối (Datasources) dùng chung vẫn được giữ.
- Xóa một Datasource sẽ xóa Tags và Bindings tạo từ nó ở mọi project.
- Xóa một User đang sở hữu Project sẽ bị **chặn** bởi `ON DELETE RESTRICT` để bảo vệ dữ liệu dự án.

---

## 5. Lưu ý kiến trúc cho các giai đoạn tiếp theo (Roadmap)
- **Alarm Engine**: Sẽ bổ sung bảng `alarm_definitions`, `alarm_events`, `alarm_acknowledgements`.
- **Historian / Trend Engine**: Khuyến nghị dùng TimescaleDB extension hoặc phân vùng bảng (Table Partitioning by time) cho `tag_history` khi lưu trữ chuỗi thời gian hàng triệu mẫu/giây.

## Migration 007: project code

Apply `007_project_code_assets.sql` after 006 for standalone SQL installations.
Backend installations use Prisma migration `20260924000000_project_code_assets`
with `pnpm prisma:deploy` from `designer-server`, after verifying the target database.
Use only the migration mechanism appropriate to the installation, not both.
This creates reusable HTML/script assets and registers the HTML widget. No seed is needed.

Validation:
```sql
SELECT type FROM widget_definitions WHERE type = 'HTML';
SELECT project_id, kind, name, revision FROM project_code_assets;
SELECT tgname FROM pg_trigger
WHERE tgname IN ('widgets_validate_code', 'project_code_restrict_delete');
```
