# Database FINE Designer

Backend dùng PostgreSQL qua Prisma. Nguồn schema runtime nằm ở [schema.prisma](../designer-server/prisma/schema.prisma) và [prisma/migrations](../designer-server/prisma/migrations). Thư mục này chứa bộ SQL độc lập, seed SQL và tài liệu; không chạy chồng hai hệ migration trên cùng database.

## Khởi tạo cho backend

Chạy trong `designer-server/`, sau khi cấu hình DATABASE_URL và xác nhận đúng local/test database:

```bash
pnpm prisma:generate
pnpm prisma:deploy
```

`prisma:generate` chỉ sinh client; `prisma:deploy` thay đổi schema. Seed demo riêng: `pnpm prisma:seed`, có thể ghi lại user/password và dữ liệu mẫu. Không dùng seed như bước nâng cấp dữ liệu production.

Tạo migration mới khi sửa schema trong môi trường phát triển: `pnpm prisma:migrate --name <change_name>`. Giữ nguyên migration đã áp dụng. Kiểm tra trạng thái bằng `pnpm prisma migrate status` với đúng cấu hình database.

## Database đã có dữ liệu

Sao lưu và đối chiếu schema thực tế, bảng `_prisma_migrations`, constraint/trigger và lịch sử SQL trước khi baseline. `prisma/existing-schema-upgrade.sql` là script chuyển đổi lịch sử cụ thể, không phải cách nâng cấp mọi phiên bản. Không chạy script đó rồi đánh dấu init đã applied nếu chưa xác minh schema tương ứng; không chạy seed để giải quyết migration conflict.

Tên migration trong repo là định danh sắp thứ tự, không phải bằng chứng nó đã chạy hay thời điểm triển khai. Repo có migration mang tên ngày sau ngày tài liệu được rà soát.

## SQL độc lập

`seeds/data-table-demo.sql` tạo dữ liệu mẫu cho widget DATA_TABLE trên một database riêng (`createdb fine_demo_plant` rồi `psql -d fine_demo_plant -f database/seeds/data-table-demo.sql`), kèm login chỉ đọc `fine_reader`; không chạy trên database của FINE Designer.

`migrations/` chứa chuỗi SQL riêng; `seeds/001_demo_data.sql` là seed cho luồng đó. Đây không phải đường cài đặt khuyến nghị cho backend Prisma và không khẳng định tự động tương đương hoàn toàn với mọi Prisma migration (ví dụ chuỗi SQL không tạo `auth_sessions`/`refresh_tokens` của designer, vốn đến từ Prisma `20260917000000_add_auth_sessions`, nên backend không đăng nhập được trên database dựng chỉ bằng chuỗi này).

Nếu duy trì một cài đặt SQL độc lập, áp dụng những file còn thiếu theo thứ tự tên đầy đủ; có **hai file cùng tiền tố 016**, không bỏ sót một file chỉ vì số giống nhau. Dùng `psql -v ON_ERROR_STOP=1 -d <local_database> -f <migration_file>` cho từng bước đã kiểm tra. Các migration lịch sử có thể thay đổi dữ liệu, không chỉ thêm bảng.

Danh mục SQL hiện có:

- `001_initial_schema.sql`
- `002_add_project_catalog_fields.sql`
- `003_add_widget_catalog_and_properties.sql`
- `004_add_project_screen_size.sql`
- `005_simplify_project_status.sql`
- `006_set_all_projects_stopped.sql`
- `007_project_code_assets.sql`
- `008_add_project_publication_and_opcua_node_ids.sql`
- `009_add_role_permissions.sql`
- `010_refine_system_role_permissions.sql`
- `011_remove_user_email.sql`
- `012_add_advanced_widget_catalog.sql`
- `013_add_screen_design_version.sql`
- `014_add_project_localization.sql`
- `015_backfill_project_languages.sql`
- `016_add_language_selector_widget.sql`
- `016_add_project_publications.sql`
- `017_share_datasources_across_projects.sql`
- `018_add_popup_widget.sql`
- `019_independent_datasources.sql`
- `020_add_project_symbols.sql`
- `021_screen_documents_components_releases.sql`
- `022_add_agent_conversations.sql`
- `023_add_project_runtime_auth.sql`
- `024_add_release_builds.sql`
- `025_add_tag_list_index.sql`
- `026_widget_catalog_radio_and_default_cleanup.sql`
- `027_add_project_database_connections.sql`
- `028_project_scoped_datasources.sql`
- `029_add_data_table_widget.sql`
- `030_add_chart_widgets.sql`
- `031_add_project_member_manage_flag.sql`
- `032_add_triangle_widget.sql`
- `033_fix_icon_default_config.sql`
- `034_widget_actions_sort_order.sql`
- `035_event_handlers.sql`
- `036_alarms_history_audit.sql`
- `037_retire_equipment_widgets.sql`
- `038_project_glossary.sql`
- `039_project_glossary_sort_order.sql`
- `040_personal_access_tokens.sql`
- `041_retire_basic_widgets.sql`
- `042_runtime_independent_accounts.sql`
- `043_runtime_login_screen.sql`
- `044_internal_variable_values.sql`
- `045_add_model_3d_widget.sql`
- `046_project_startup_script.sql`
- `047_agent_message_selection.sql`
- `048_light_frame_defaults.sql`

## Các nhóm dữ liệu

Tài khoản designer và RBAC; project/member; datasource/tag theo project; screen/widget/binding/action; ScreenDocument/component versions; localization/code/symbol/assets; publication/release build; hội thoại AI; token truy cập cá nhân (MCP); Từ điển dự án; event handler; role runtime và quyền; database connection ngoài; cảnh báo (`tag_alarms`, `alarm_events`), historian (`tag_samples`) và audit log (`audit_logs`). Tài khoản runtime, refresh token và lịch sử đăng nhập không nằm trong `public` mà ở schema riêng `proj_<id>` của từng project (xem [schema reference](docs/database-schema.md)); backup bằng `pg_dump` cả database đã bao gồm các schema này. Bảng cũ `project_runtime_users`, `project_runtime_sessions`, `project_runtime_refresh_tokens` vẫn còn trong `public` sau 042 (không dùng, giữ để quay lại phiên bản trước; dữ liệu đã chép sang `proj_<id>`); không đưa `password_hash`/`token_hash` của chúng vào báo cáo. Giá trị hiện tại của biến nội bộ nằm trong `internal_variable_values` (từ 044), nên được backup cùng database.

[Schema reference](docs/database-schema.md) liệt kê tất cả model/field/index hiện tại; [ERD](docs/erd.md) liệt kê quan hệ và cascade. Không coi các bảng widget là nơi duy nhất lưu bản thiết kế: `/design` đồng bộ sang document, `/document` cập nhật projection theo đường riêng.

## Kiểm tra chỉ đọc

```sql
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;

SELECT status, count(*) FROM project_publications GROUP BY status;

SELECT s.id, s.name, s.design_version, d.revision
FROM screens s
LEFT JOIN screen_documents d ON d.screen_id = s.id;

SELECT project_id, name, type, last_test_status
FROM project_database_connections;
```

Không chọn password_hash, token_hash, encrypted_password hoặc config chứa credential để đưa vào báo cáo/log. FK/check/index/trigger thực tế phải được kiểm tra thêm nếu đang đánh giá một database cũ.

## Sao lưu

Cần lưu PostgreSQL cùng uploads và release storage để khôi phục thiết kế/media/runtime đầy đủ. Khóa mã hóa database connections là thành phần riêng cần giữ ổn định. Thực hành restore ở local/test; không reset database đang dùng để thử migration.

Migration `037_retire_equipment_widgets.sql` chuyển 10 widget thiết bị cũ sang
`ICON`, giữ widget/binding/action/bản dịch và cập nhật document/symbol. Xem
[chiến lược chuyển đổi](../docs/hmi-architecture.md#widget-thiết-bị-đã-chuyển-sang-icon).
Backend Prisma có migration tương ứng `20261021000000_retire_equipment_widgets`;
chỉ dùng một hệ migration trên mỗi database.
