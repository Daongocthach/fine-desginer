# Schema database hiện tại

Nguồn đối chiếu: [Prisma schema](../../designer-server/prisma/schema.prisma) và [Prisma migrations](../../designer-server/prisma/migrations). Danh mục dưới mô tả schema trong source, không xác nhận migration nào đã được áp dụng trên database đang chạy.

## Quy ước đọc

- Field Prisma camelCase có thể ánh xạ cột SQL snake_case qua `@map`.
- `?` là nullable; `[]` là collection quan hệ và không phải cột SQL.
- Bảng field liệt kê toàn bộ scalar field và khai báo Prisma nguyên gốc, gồm default, unique, PK và kiểu database khi được chỉ định. Quan hệ được liệt kê riêng trong [ERD](erd.md).
- JSON như document, snapshot, config và source có contract trong service/hmi-core; không suy ra cấu trúc chỉ từ kiểu Json.
- Một số UUID audit (`createdById`, `updatedById`, ...) không có relation Prisma. Không coi mọi field kết thúc bằng Id là FK.
- Enum `Role` còn tồn tại trong schema nhưng `User.role` là String liên kết bảng roles. ProjectStatus là STOPPED/RUNNING; TranslationStatus là SOURCE/AI/MANUAL/STALE.

## Ràng buộc ngoài Prisma

SQL migrations có partial unique index (startup screen, default language, một DRAFT component), check constraint, trigger validation và immutability mà `schema.prisma` không diễn tả đầy đủ. Khi thay đổi hành vi, đọc cả SQL tạo và migration sửa/xóa trigger về sau.

`screen_documents.revision >= 1` khi đã lưu; document chuyển đổi trong bộ nhớ có thể trả revision 0. Component definition cho project là template/composite; version DRAFT/PUBLISHED và version >= 1. Database connection có check type, port 1–65535, timeout 1000–60000 theo bước 1000, configVersion >= 1 và trạng thái test SUCCESS/FAILED hoặc null.

Schema mới gắn datasource với project; composite FK của tag bảo đảm cùng project. Migration 028 chuyển kết nối dùng chung thành bản theo project và thêm datasource_legacy_ids để giữ tham chiếu cũ. API kết nối nằm dưới `/api/projects/:projectId/datasources` (quyền theo project); kết nối của project khác trả về 404, và tag chỉ được tạo trên kết nối cùng project. Hai hệ session designer/runtime tách biệt.

Migration 042 chỉ mở rộng: bảng cũ `project_runtime_users`, `project_runtime_sessions`, `project_runtime_refresh_tokens` và cột `project_runtime_roles.can_write` vẫn còn trong database (giữ để quay lại phiên bản trước) nhưng không còn trong Prisma và không được dùng; FK từ tài khoản runtime cũ tới role đã bị bỏ. Từ 042, `projects.runtime_auth_mode` có CHECK `PROJECT`/`PUBLIC` (DESIGNER đã chuyển thành PROJECT); từ 043 cột này không còn được dùng. Widgets có thể được ghi bởi đường `/design` chuyển tiếp hoặc projection từ `/document`; không sửa trực tiếp bảng để thay thế các service này.

## Danh mục model

Có **36 model** trong schema hiện tại.

| Model                        | Bảng SQL                         | Vai trò                                                                          |
| ---------------------------- | -------------------------------- | -------------------------------------------------------------------------------- |
| `User`                       | `users`                          | Tài khoản designer; role liên kết roles.code, không có email.                    |
| `AccessRole`                 | `roles`                          | Vai trò hệ thống, gồm role mặc định và tùy chỉnh.                                |
| `Permission`                 | `permissions`                    | Danh mục quyền hệ thống.                                                         |
| `RolePermission`             | `role_permissions`               | Liên kết nhiều-nhiều role và permission.                                         |
| `AuthSession`                | `auth_sessions`                  | Phiên designer, thời hạn và trạng thái thu hồi.                                  |
| `RefreshToken`               | `refresh_tokens`                 | Hash refresh token designer, thời điểm dùng/thu hồi.                             |
| `PersonalAccessToken`        | `personal_access_tokens`         | Hash token truy cập cá nhân cho công cụ ngoài (MCP), phạm vi READ/WRITE.          |
| `Project`                    | `projects`                       | Dự án, owner, trạng thái, kích thước màn hình, active release và runtime access. |
| `ProjectPublication`         | `project_publications`           | Snapshot release, phiên bản và trạng thái job build/artifact.                    |
| `ProjectMember`              | `project_members`                | Quyền VIEW/EDIT/ADMIN của thành viên dự án.                                      |
| `ProjectLanguage`            | `project_languages`              | Locale của dự án; default locale được ràng buộc thêm bằng SQL.                   |
| `Datasource`                 | `datasources`                    | Kết nối công nghiệp thuộc project theo schema mới.                               |
| `DatasourceLegacyId`         | `datasource_legacy_ids`          | Mapping ID datasource cũ sang bản sao của từng project cho dữ liệu bất biến.     |
| `Tag`                        | `tags`                           | Biến tham chiếu datasource cùng project qua composite FK.                        |
| `Screen`                     | `screens`                        | Metadata màn hình, PAGE/POPUP và designVersion.                                  |
| `WidgetDefinition`           | `widget_definitions`             | Catalog widget truyền thống và config/property schema mặc định.                  |
| `Widget`                     | `widgets`                        | Widget rows dùng bởi frontend hiện tại; đồng bộ với ScreenDocument qua service.  |
| `WidgetTranslation`          | `widget_translations`            | Bản dịch widget/property/locale; sourceValue phục vụ xác định bản dịch cũ.       |
| `ProjectGlossaryTerm`        | `project_glossary_terms`         | Từ điển dự án: khóa dùng chung `{t.key}` trong nội dung widget, texts theo locale (JSONB). |
| `WidgetBinding`              | `widget_bindings`                | Binding widget property với tag.                                                 |
| `WidgetAction`               | `widget_actions`                 | Chuỗi hành động theo sự kiện của widget; target là chuỗi, không phải foreign key. |
| `EventHandler`               | `event_handlers`                 | Chuỗi hành động theo sự kiện của màn hình (screen_id).                            |
| `ProjectCodeAsset`           | `project_code_assets`            | HTML/SCRIPT dùng chung trong project, quản lý revision.                          |
| `ProjectSymbol`              | `project_symbols`                | Symbol widget có thể tái sử dụng trong editor hiện hành.                         |
| `ScreenDocumentRow`          | `screen_documents`               | Document JSON của screen; revision dùng optimistic concurrency ở API document.   |
| `ComponentDefinition`        | `component_definitions`          | Definition template/composite thuộc project; builtins nằm trong code.            |
| `ComponentVersion`           | `component_versions`             | Source/checksum theo version; SQL bảo vệ version PUBLISHED.                      |
| `ProjectAsset`               | `project_assets`                 | Metadata ảnh và mô hình 3D upload của project; file nằm ngoài PostgreSQL.        |
| `AgentConversation`          | `agent_conversations`            | Hội thoại riêng của user trên screen.                                            |
| `AgentMessage`               | `agent_messages`                 | Tin nhắn, proposal, plan, trạng thái apply; imageNames chỉ giữ tên ảnh.          |
| `ProjectRuntimeRole`         | `project_runtime_roles`          | Vai trò vận hành theo project: mã quyền và màn hình mở đầu (xuất bản theo release). |
| `ProjectDatabaseConnection`  | `project_database_connections`   | Kết nối PostgreSQL/MySQL/SQL Server ngoài, cấu hình và test; mật khẩu mã hóa.    |
| `TagAlarm`                   | `tag_alarms`                     | Điều kiện báo động trên tag, được đánh giá khi dự án RUNNING.                    |
| `AlarmEvent`                 | `alarm_events`                   | Mỗi lần phát/hết/xác nhận báo động.                                              |
| `TagSample`                  | `tag_samples`                    | Mẫu historian của tag bật `historyEnabled`; không có FK.                         |
| `InternalVariableValue`      | `internal_variable_values`       | Giá trị hiện tại của biến nội bộ (tag của datasource INTERNAL); xóa theo tag.    |
| `AuditLog`                   | `audit_logs`                     | Nhật ký kiểm toán; không có FK để giữ lại khi xóa tài khoản/dự án.               |

Dữ liệu runtime (tài khoản, refresh token, lịch sử đăng nhập) nằm ngoài Prisma, trong schema riêng của từng project; xem mục "Schema runtime của project" bên dưới.

## User — users

Tài khoản designer; role liên kết roles.code, không có email.

| Field Prisma   | Cột SQL         | Kiểu       | Khai báo                                                           |
| -------------- | --------------- | ---------- | ------------------------------------------------------------------ |
| `id`           | `id`            | `String`   | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`          |
| `username`     | `username`      | `String`   | `@unique @db.VarChar(100)`                                         |
| `passwordHash` | `password_hash` | `String`   | `@map("password_hash")`                                            |
| `displayName`  | `display_name`  | `String?`  | `@map("display_name") @db.VarChar(150)`                            |
| `role`         | `role`          | `String`   | `@default("VIEWER") @db.VarChar(50)`                               |
| `status`       | `status`        | `String`   | `@default("ACTIVE") @db.VarChar(50)`                               |
| `createdAt`    | `created_at`    | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`    | `updated_at`    | `DateTime` | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

## AccessRole — roles

Vai trò hệ thống, gồm role mặc định và tùy chỉnh.

| Field Prisma  | Cột SQL       | Kiểu       | Khai báo                                                           |
| ------------- | ------------- | ---------- | ------------------------------------------------------------------ |
| `id`          | `id`          | `String`   | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`          |
| `code`        | `code`        | `String`   | `@unique @db.VarChar(50)`                                          |
| `name`        | `name`        | `String`   | `@db.VarChar(100)`                                                 |
| `description` | `description` | `String?`  | —                                                                  |
| `isSystem`    | `is_system`   | `Boolean`  | `@default(false) @map("is_system")`                                |
| `createdAt`   | `created_at`  | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`   | `updated_at`  | `DateTime` | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

## Permission — permissions

Danh mục quyền hệ thống.

| Field Prisma  | Cột SQL       | Kiểu       | Khai báo                                                           |
| ------------- | ------------- | ---------- | ------------------------------------------------------------------ |
| `id`          | `id`          | `String`   | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`          |
| `code`        | `code`        | `String`   | `@unique @db.VarChar(100)`                                         |
| `name`        | `name`        | `String`   | `@db.VarChar(150)`                                                 |
| `description` | `description` | `String?`  | —                                                                  |
| `group`       | `group`       | `String`   | `@default("General") @db.VarChar(100)`                             |
| `isSystem`    | `is_system`   | `Boolean`  | `@default(false) @map("is_system")`                                |
| `createdAt`   | `created_at`  | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`   | `updated_at`  | `DateTime` | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

## RolePermission — role_permissions

Liên kết nhiều-nhiều role và permission.

| Field Prisma   | Cột SQL         | Kiểu       | Khai báo                                                |
| -------------- | --------------- | ---------- | ------------------------------------------------------- |
| `roleId`       | `role_id`       | `String`   | `@map("role_id") @db.Uuid`                              |
| `permissionId` | `permission_id` | `String`   | `@map("permission_id") @db.Uuid`                        |
| `createdAt`    | `created_at`    | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)` |

Khóa/index khai báo trong Prisma:

```prisma
@@id([roleId, permissionId])
@@index([permissionId], map: "idx_role_permissions_permission_id")
```

## AuthSession — auth_sessions

Phiên designer, thời hạn và trạng thái thu hồi.

| Field Prisma | Cột SQL      | Kiểu        | Khai báo                                                           |
| ------------ | ------------ | ----------- | ------------------------------------------------------------------ |
| `id`         | `id`         | `String`    | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`          |
| `userId`     | `user_id`    | `String`    | `@map("user_id") @db.Uuid`                                         |
| `expiresAt`  | `expires_at` | `DateTime`  | `@map("expires_at") @db.Timestamptz(6)`                            |
| `revokedAt`  | `revoked_at` | `DateTime?` | `@map("revoked_at") @db.Timestamptz(6)`                            |
| `userAgent`  | `user_agent` | `String?`   | `@map("user_agent") @db.VarChar(500)`                              |
| `ipAddress`  | `ip_address` | `String?`   | `@map("ip_address") @db.VarChar(100)`                              |
| `createdAt`  | `created_at` | `DateTime`  | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`  | `updated_at` | `DateTime`  | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

Khóa/index khai báo trong Prisma:

```prisma
@@index([userId], map: "idx_auth_sessions_user_id")
@@index([expiresAt], map: "idx_auth_sessions_expires_at")
```

## PersonalAccessToken — personal_access_tokens

Token truy cập cá nhân cho công cụ ngoài (MCP: Claude Code, VSCode). Chỉ lưu hash SHA-256; `scope` READ chỉ cho công cụ đọc, WRITE cho phép áp dụng thay đổi (vẫn giới hạn theo quyền project).

| Field Prisma | Cột SQL        | Kiểu        | Khai báo                                                  |
| ------------ | -------------- | ----------- | --------------------------------------------------------- |
| `id`         | `id`           | `String`    | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid` |
| `userId`     | `user_id`      | `String`    | `@map("user_id") @db.Uuid`                                |
| `name`       | `name`         | `String`    | `@db.VarChar(100)`                                        |
| `tokenHash`  | `token_hash`   | `String`    | `@unique @map("token_hash") @db.VarChar(64)`              |
| `prefix`     | `prefix`       | `String`    | `@db.VarChar(16)`                                         |
| `scope`      | `scope`        | `String`    | `@default("READ") @db.VarChar(20)`                        |
| `expiresAt`  | `expires_at`   | `DateTime?` | `@map("expires_at") @db.Timestamptz(6)`                   |
| `lastUsedAt` | `last_used_at` | `DateTime?` | `@map("last_used_at") @db.Timestamptz(6)`                 |
| `revokedAt`  | `revoked_at`   | `DateTime?` | `@map("revoked_at") @db.Timestamptz(6)`                   |
| `createdAt`  | `created_at`   | `DateTime`  | `@default(now()) @map("created_at") @db.Timestamptz(6)`   |

Khóa/index khai báo trong Prisma:

```prisma
@@index([userId], map: "idx_personal_access_tokens_user_id")
```

## RefreshToken — refresh_tokens

Hash refresh token designer, thời điểm dùng/thu hồi.

| Field Prisma | Cột SQL      | Kiểu        | Khai báo                                                  |
| ------------ | ------------ | ----------- | --------------------------------------------------------- |
| `id`         | `id`         | `String`    | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid` |
| `sessionId`  | `session_id` | `String`    | `@map("session_id") @db.Uuid`                             |
| `tokenHash`  | `token_hash` | `String`    | `@unique @map("token_hash") @db.VarChar(64)`              |
| `expiresAt`  | `expires_at` | `DateTime`  | `@map("expires_at") @db.Timestamptz(6)`                   |
| `usedAt`     | `used_at`    | `DateTime?` | `@map("used_at") @db.Timestamptz(6)`                      |
| `revokedAt`  | `revoked_at` | `DateTime?` | `@map("revoked_at") @db.Timestamptz(6)`                   |
| `createdAt`  | `created_at` | `DateTime`  | `@default(now()) @map("created_at") @db.Timestamptz(6)`   |

Khóa/index khai báo trong Prisma:

```prisma
@@index([sessionId], map: "idx_refresh_tokens_session_id")
@@index([expiresAt], map: "idx_refresh_tokens_expires_at")
```

## Project — projects

Dự án, owner, trạng thái, kích thước màn hình, active release và runtime access.

| Field Prisma           | Cột SQL                   | Kiểu            | Khai báo                                                                                                                                 |
| ---------------------- | ------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                   | `id`                      | `String`        | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`                                                                                |
| `code`                 | `code`                    | `String`        | `@unique @default(dbgenerated("('PRJ-'::text \|\| lpad((nextval('project_code_seq'::regclass))::text, 6, '0'::text))")) @db.VarChar(50)` |
| `name`                 | `name`                    | `String`        | `@db.VarChar(200)`                                                                                                                       |
| `description`          | `description`             | `String?`       | —                                                                                                                                        |
| `thumbnailUrl`         | `thumbnail_url`           | `String?`       | `@map("thumbnail_url") @db.VarChar(2048)`                                                                                                |
| `ownerId`              | `owner_id`                | `String`        | `@map("owner_id") @db.Uuid`                                                                                                              |
| `status`               | `status`                  | `ProjectStatus` | `@default(STOPPED)`                                                                                                                      |
| `publishedAt`          | `published_at`            | `DateTime?`     | `@map("published_at") @db.Timestamptz(6)`                                                                                                |
| `screenWidth`          | `screen_width`            | `Int`           | `@default(1920) @map("screen_width")`                                                                                                    |
| `screenHeight`         | `screen_height`           | `Int`           | `@default(1080) @map("screen_height")`                                                                                                   |
| `screenTheme`          | `screen_theme`            | `String`        | `@default("light") @map("screen_theme") @db.VarChar(10)` — `light`/`dark`; màn hình không tự chọn theme thì theo giá trị này (từ 049)      |
| `screenBackground`     | `screen_background`       | `String?`       | `@map("screen_background") @db.VarChar(100)` — màu nền mọi màn hình không có màu riêng; null: màu mặc định của theme (từ 049)            |
| `activePublicationId`  | `active_publication_id`   | `String?`       | `@map("active_publication_id") @db.Uuid`                                                                                                 |
| `runtimeAuthMode`      | `runtime_auth_mode`       | `String`        | `@default("PROJECT") @map("runtime_auth_mode") @db.VarChar(20)` — không còn dùng (từ 043), giữ để quay lại phiên bản trước                |
| `runtimeLoginScreenId` | `runtime_login_screen_id` | `String?`       | `@map("runtime_login_screen_id") @db.Uuid` → `screens.id` (SetNull) — màn hình đăng nhập do dự án tự thiết kế                             |
| `runtimeAllowRegister` | `runtime_allow_register`  | `Boolean`       | `@default(false) @map("runtime_allow_register")`                                                                                         |
| `runtimeRequireApproval` | `runtime_require_approval` | `Boolean`     | `@default(true) @map("runtime_require_approval")`                                                                                        |
| `runtimeDefaultRoleId` | `runtime_default_role_id` | `String?`       | `@map("runtime_default_role_id") @db.Uuid`                                                                                               |
| `runtimeAccessTokenTtlMinutes` | `runtime_access_token_ttl_minutes` | `Int` | `@default(15) @map("runtime_access_token_ttl_minutes")` (1–1440)                                                                      |
| `runtimeRefreshTokenTtlDays` | `runtime_refresh_token_ttl_days` | `Int`   | `@default(7) @map("runtime_refresh_token_ttl_days")` (1–365)                                                                             |
| `startupScriptId`      | `startup_script_id`       | `String?`       | `@map("startup_script_id") @db.Uuid`; FK `project_code_assets.id`, `ON DELETE SET NULL`. Script khởi động server chạy khi dự án khởi động |
| `startupFunction`      | `startup_function`        | `String?`       | `@map("startup_function") @db.VarChar(100)`; hàm export của script khởi động                                                          |
| `createdAt`            | `created_at`              | `DateTime`      | `@default(now()) @map("created_at") @db.Timestamptz(6)`                                                                                  |
| `updatedAt`            | `updated_at`              | `DateTime`      | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)`                                                                       |

Khóa/index khai báo trong Prisma:

```prisma
@@index([name], map: "idx_projects_name")
@@index([ownerId], map: "idx_projects_owner_id")
@@index([status], map: "idx_projects_status")
```

## ProjectPublication — project_publications

Snapshot release, phiên bản và trạng thái job build/artifact.

| Field Prisma       | Cột SQL             | Kiểu        | Khai báo                                                  |
| ------------------ | ------------------- | ----------- | --------------------------------------------------------- |
| `id`               | `id`                | `String`    | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid` |
| `projectId`        | `project_id`        | `String`    | `@map("project_id") @db.Uuid`                             |
| `sequence`         | `sequence`          | `Int`       | —                                                         |
| `version`          | `version`           | `String`    | `@db.VarChar(50)`                                         |
| `format`           | `format`            | `Int`       | `@default(1)`                                             |
| `note`             | `note`              | `String?`   | `@db.VarChar(500)`                                        |
| `createdById`      | `created_by`        | `String?`   | `@map("created_by") @db.Uuid`                             |
| `snapshot`         | `snapshot`          | `Json`      | —                                                         |
| `status`           | `status`            | `String`    | `@default("QUEUED") @db.VarChar(20)`                      |
| `activateOnReady`  | `activate_on_ready` | `Boolean`   | `@default(false) @map("activate_on_ready")`               |
| `buildAttempts`    | `build_attempts`    | `Int`       | `@default(0) @map("build_attempts")`                      |
| `buildError`       | `build_error`       | `String?`   | `@map("build_error") @db.VarChar(2000)`                   |
| `buildQueuedAt`    | `build_queued_at`   | `DateTime?` | `@map("build_queued_at") @db.Timestamptz(6)`              |
| `buildStartedAt`   | `build_started_at`  | `DateTime?` | `@map("build_started_at") @db.Timestamptz(6)`             |
| `buildFinishedAt`  | `build_finished_at` | `DateTime?` | `@map("build_finished_at") @db.Timestamptz(6)`            |
| `buildLeaseUntil`  | `build_lease_until` | `DateTime?` | `@map("build_lease_until") @db.Timestamptz(6)`            |
| `buildWorker`      | `build_worker`      | `String?`   | `@map("build_worker") @db.VarChar(100)`                   |
| `runtimeVersion`   | `runtime_version`   | `String?`   | `@map("runtime_version") @db.VarChar(100)`                |
| `artifactChecksum` | `artifact_checksum` | `String?`   | `@map("artifact_checksum") @db.VarChar(64)`               |
| `artifactSize`     | `artifact_size`     | `BigInt?`   | `@map("artifact_size")`                                   |
| `packageData`      | `package_data`      | `Json?`     | `@map("package_data")`                                    |
| `createdAt`        | `created_at`        | `DateTime`  | `@default(now()) @map("created_at") @db.Timestamptz(6)`   |

Khóa/index khai báo trong Prisma:

```prisma
@@index([status, buildQueuedAt], map: "idx_project_publications_status_queued")
@@unique([projectId, sequence], map: "uq_project_publications_project_sequence")
@@unique([projectId, version], map: "uq_project_publications_project_version")
@@index([projectId, createdAt], map: "idx_project_publications_project_created")
```

## ProjectMember — project_members

Quyền VIEW/EDIT/ADMIN của thành viên dự án.

| Field Prisma | Cột SQL      | Kiểu       | Khai báo                                                  |
| ------------ | ------------ | ---------- | --------------------------------------------------------- |
| `id`         | `id`         | `String`   | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid` |
| `projectId`  | `project_id` | `String`   | `@map("project_id") @db.Uuid`                             |
| `userId`     | `user_id`    | `String`   | `@map("user_id") @db.Uuid`                                |
| `permission` | `permission` | `String`   | `@db.VarChar(50)`                                         |
| `canManageMembers` | `can_manage_members` | `Boolean` | `@default(false) @map("can_manage_members")` — cho phép thành viên không phải ADMIN thêm thành viên khác |
| `createdAt`  | `created_at` | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)`   |

Khóa/index khai báo trong Prisma:

```prisma
@@unique([projectId, userId], map: "uq_project_members_project_user")
@@index([projectId], map: "idx_project_members_project_id")
@@index([userId], map: "idx_project_members_user_id")
```

## ProjectLanguage — project_languages

Locale của dự án; default locale được ràng buộc thêm bằng SQL.

| Field Prisma  | Cột SQL        | Kiểu       | Khai báo                                                           |
| ------------- | -------------- | ---------- | ------------------------------------------------------------------ |
| `id`          | `id`           | `String`   | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`          |
| `projectId`   | `project_id`   | `String`   | `@map("project_id") @db.Uuid`                                      |
| `locale`      | `locale`       | `String`   | `@db.VarChar(35)`                                                  |
| `displayName` | `display_name` | `String`   | `@map("display_name") @db.VarChar(100)`                            |
| `isDefault`   | `is_default`   | `Boolean`  | `@default(false) @map("is_default")`                               |
| `createdAt`   | `created_at`   | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`   | `updated_at`   | `DateTime` | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

Khóa/index khai báo trong Prisma:

```prisma
@@unique([projectId, locale], map: "uq_project_languages_project_locale")
@@index([projectId], map: "idx_project_languages_project_id")
```

## Datasource — datasources

Kết nối công nghiệp thuộc project theo schema mới.

| Field Prisma | Cột SQL       | Kiểu       | Khai báo                                                           |
| ------------ | ------------- | ---------- | ------------------------------------------------------------------ |
| `id`         | `id`          | `String`   | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`          |
| `projectId`  | `project_id`  | `String`   | `@map("project_id") @db.Uuid`                                      |
| `externalId` | `external_id` | `String`   | `@map("external_id") @db.VarChar(255)`                             |
| `name`       | `name`        | `String`   | `@db.VarChar(200)`                                                 |
| `type`       | `type`        | `String`   | `@db.VarChar(50)`                                                  |
| `status`     | `status`      | `String`   | `@default("ACTIVE") @db.VarChar(50)`                               |
| `config`     | `config`      | `Json`     | `@default("{}")`                                                   |
| `createdAt`  | `created_at`  | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`  | `updated_at`  | `DateTime` | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

Khóa/index khai báo trong Prisma:

```prisma
@@unique([projectId, id], map: "uq_datasources_project_id_id")
@@index([projectId, name, id], map: "idx_datasources_project_name")
@@index([externalId], map: "idx_datasources_external_id")
```

## DatasourceLegacyId — datasource_legacy_ids

Mapping ID datasource cũ sang bản sao của từng project cho dữ liệu bất biến.

| Field Prisma   | Cột SQL         | Kiểu       | Khai báo                                                |
| -------------- | --------------- | ---------- | ------------------------------------------------------- |
| `projectId`    | `project_id`    | `String`   | `@map("project_id") @db.Uuid`                           |
| `legacyId`     | `legacy_id`     | `String`   | `@map("legacy_id") @db.Uuid`                            |
| `datasourceId` | `datasource_id` | `String`   | `@map("datasource_id") @db.Uuid`                        |
| `createdAt`    | `created_at`    | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)` |

Khóa/index khai báo trong Prisma:

```prisma
@@id([projectId, legacyId], map: "datasource_legacy_ids_pkey")
@@index([projectId, datasourceId], map: "idx_datasource_legacy_ids_datasource")
```

## Tag — tags

Biến tham chiếu datasource cùng project qua composite FK.

| Field Prisma   | Cột SQL         | Kiểu       | Khai báo                                                           |
| -------------- | --------------- | ---------- | ------------------------------------------------------------------ |
| `id`           | `id`            | `String`   | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`          |
| `projectId`    | `project_id`    | `String`   | `@map("project_id") @db.Uuid`                                      |
| `datasourceId` | `datasource_id` | `String`   | `@map("datasource_id") @db.Uuid`                                   |
| `externalId`   | `external_id`   | `String`   | `@map("external_id") @db.VarChar(512)`                             |
| `name`         | `name`          | `String`   | `@db.VarChar(200)`                                                 |
| `address`      | `address`       | `String`   | `@db.VarChar(512)`                                                 |
| `dataType`     | `data_type`     | `String`   | `@map("data_type") @db.VarChar(50)`                                |
| `access`       | `access`        | `String`   | `@default("READ") @db.VarChar(50)`                                 |
| `unit`         | `unit`          | `String?`  | `@db.VarChar(50)`                                                  |
| `config`       | `config`        | `Json`     | `@default("{}")`                                                   |
| `historyEnabled`  | `history_enabled`  | `Boolean` | `@default(false) @map("history_enabled")` — lưu lịch sử khi dự án chạy |
| `historyDeadband` | `history_deadband` | `Float`   | `@default(0) @map("history_deadband")` — thay đổi tối thiểu để lưu |
| `createdAt`    | `created_at`    | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`    | `updated_at`    | `DateTime` | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

Khóa/index khai báo trong Prisma:

```prisma
@@unique([projectId, datasourceId, externalId], map: "uq_tags_project_datasource_external_id")
@@index([projectId], map: "idx_tags_project_id")
@@index([projectId, datasourceId, name, id], map: "idx_tags_project_datasource_name")
@@index([address], map: "idx_tags_address")
@@index([config], map: "idx_tags_config_gin", type: Gin)
@@index([datasourceId], map: "idx_tags_datasource_id")
@@index([externalId], map: "idx_tags_external_id")
@@index([name], map: "idx_tags_name")
```

## Screen — screens

Metadata màn hình, PAGE/POPUP và designVersion.

| Field Prisma    | Cột SQL          | Kiểu       | Khai báo                                                           |
| --------------- | ---------------- | ---------- | ------------------------------------------------------------------ |
| `id`            | `id`             | `String`   | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`          |
| `projectId`     | `project_id`     | `String`   | `@map("project_id") @db.Uuid`                                      |
| `name`          | `name`           | `String`   | `@db.VarChar(200)`                                                 |
| `description`   | `description`    | `String?`  | —                                                                  |
| `type`          | `type`           | `String`   | `@default("PAGE") @db.VarChar(50)`                                 |
| `width`         | `width`          | `Int`      | `@default(1920)`                                                   |
| `height`        | `height`         | `Int`      | `@default(1080)`                                                   |
| `isStartup`     | `is_startup`     | `Boolean`  | `@default(false) @map("is_startup")`                               |
| `background`    | `background`     | `String?`  | `@db.VarChar(100)`                                                 |
| `config`        | `config`         | `Json`     | `@default("{}")`                                                   |
| `designVersion` | `design_version` | `Int`      | `@default(1) @map("design_version")`                               |
| `createdAt`     | `created_at`     | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`     | `updated_at`     | `DateTime` | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

Khóa/index khai báo trong Prisma:

```prisma
@@index([name], map: "idx_screens_name")
@@index([projectId], map: "idx_screens_project_id")
```

## WidgetDefinition — widget_definitions

Catalog widget truyền thống và config/property schema mặc định.

| Field Prisma     | Cột SQL           | Kiểu       | Khai báo                                                           |
| ---------------- | ----------------- | ---------- | ------------------------------------------------------------------ |
| `type`           | `type`            | `String`   | `@id @db.VarChar(100)`                                             |
| `name`           | `name`            | `String`   | `@db.VarChar(150)`                                                 |
| `category`       | `category`        | `String`   | `@db.VarChar(50)`                                                  |
| `description`    | `description`     | `String?`  | —                                                                  |
| `icon`           | `icon`            | `String?`  | `@db.VarChar(100)`                                                 |
| `defaultWidth`   | `default_width`   | `Float`    | `@default(100) @map("default_width")`                              |
| `defaultHeight`  | `default_height`  | `Float`    | `@default(100) @map("default_height")`                             |
| `defaultConfig`  | `default_config`  | `Json`     | `@default("{}") @map("default_config")`                            |
| `propertySchema` | `property_schema` | `Json`     | `@default("{}") @map("property_schema")`                           |
| `isActive`       | `is_active`       | `Boolean`  | `@default(true) @map("is_active")`                                 |
| `sortOrder`      | `sort_order`      | `Int`      | `@default(0) @map("sort_order")`                                   |
| `createdAt`      | `created_at`      | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`      | `updated_at`      | `DateTime` | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

Khóa/index khai báo trong Prisma:

```prisma
@@index([category, sortOrder], map: "idx_widget_definitions_category_sort")
@@index([isActive], map: "idx_widget_definitions_active")
```

## Widget — widgets

Widget rows dùng bởi frontend hiện tại; đồng bộ với ScreenDocument qua service.

| Field Prisma     | Cột SQL            | Kiểu       | Khai báo                                                           |
| ---------------- | ------------------ | ---------- | ------------------------------------------------------------------ |
| `id`             | `id`               | `String`   | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`          |
| `screenId`       | `screen_id`        | `String`   | `@map("screen_id") @db.Uuid`                                       |
| `type`           | `type`             | `String`   | `@db.VarChar(100)`                                                 |
| `name`           | `name`             | `String`   | `@db.VarChar(200)`                                                 |
| `parentWidgetId` | `parent_widget_id` | `String?`  | `@map("parent_widget_id") @db.Uuid`                                |
| `x`              | `x`                | `Float`    | `@default(0)`                                                      |
| `y`              | `y`                | `Float`    | `@default(0)`                                                      |
| `width`          | `width`            | `Float`    | `@default(100)`                                                    |
| `height`         | `height`           | `Float`    | `@default(100)`                                                    |
| `rotation`       | `rotation`         | `Float`    | `@default(0)`                                                      |
| `zIndex`         | `z_index`          | `Int`      | `@default(0) @map("z_index")`                                      |
| `visible`        | `visible`          | `Boolean`  | `@default(true)`                                                   |
| `locked`         | `locked`           | `Boolean`  | `@default(false)`                                                  |
| `config`         | `config`           | `Json`     | `@default("{}")`                                                   |
| `createdAt`      | `created_at`       | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`      | `updated_at`       | `DateTime` | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

Khóa/index khai báo trong Prisma:

```prisma
@@index([config], map: "idx_widgets_config_gin", type: Gin)
@@index([name], map: "idx_widgets_name")
@@index([parentWidgetId], map: "idx_widgets_parent_widget_id")
@@index([screenId], map: "idx_widgets_screen_id")
```

## WidgetTranslation — widget_translations

Bản dịch widget/property/locale; sourceValue phục vụ xác định bản dịch cũ.

| Field Prisma  | Cột SQL        | Kiểu                | Khai báo                                                           |
| ------------- | -------------- | ------------------- | ------------------------------------------------------------------ |
| `id`          | `id`           | `String`            | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`          |
| `projectId`   | `project_id`   | `String`            | `@map("project_id") @db.Uuid`                                      |
| `widgetId`    | `widget_id`    | `String`            | `@map("widget_id") @db.Uuid`                                       |
| `property`    | `property`     | `String`            | `@db.VarChar(500)`                                                 |
| `locale`      | `locale`       | `String`            | `@db.VarChar(35)`                                                  |
| `value`       | `value`        | `String`            | —                                                                  |
| `status`      | `status`       | `TranslationStatus` | `@default(MANUAL)`                                                 |
| `sourceValue` | `source_value` | `String`            | `@map("source_value")`                                             |
| `createdAt`   | `created_at`   | `DateTime`          | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`   | `updated_at`   | `DateTime`          | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

Khóa/index khai báo trong Prisma:

```prisma
@@unique([widgetId, property, locale], map: "uq_widget_translations_widget_property_locale")
@@index([projectId, locale], map: "idx_widget_translations_project_locale")
@@index([widgetId], map: "idx_widget_translations_widget_id")
```

## ProjectGlossaryTerm — project_glossary_terms

Từ điển dự án. `key` được viết trong nội dung widget dưới dạng `{t.key}`; `texts` là JSON `{ "<locale>": "<nội dung>" }` chỉ gồm các ngôn ngữ của dự án. Ghi đè toàn bộ từ điển qua `PUT /projects/:id/glossary`.

| Field Prisma | Cột SQL     | Kiểu       | Khai báo                                                           |
| ------------ | ----------- | ---------- | ------------------------------------------------------------------ |
| `id`         | `id`        | `String`   | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`          |
| `projectId`  | `project_id`| `String`   | `@map("project_id") @db.Uuid`                                      |
| `key`        | `key`       | `String`   | `@db.VarChar(100)`                                                 |
| `texts`      | `texts`     | `Json`     | `@default("{}")` (JSONB)                                           |
| `sortOrder`  | `sort_order`| `Int`      | `@default(0) @map("sort_order")` — vị trí trong bảng (kéo thả)      |
| `createdAt`  | `created_at`| `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`  | `updated_at`| `DateTime` | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

Khóa/index khai báo trong Prisma:

```prisma
@@unique([projectId, key], map: "uq_project_glossary_terms_project_key")
```

## WidgetBinding — widget_bindings

Binding widget property với tag.

| Field Prisma  | Cột SQL        | Kiểu       | Khai báo                                                           |
| ------------- | -------------- | ---------- | ------------------------------------------------------------------ |
| `id`          | `id`           | `String`   | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`          |
| `widgetId`    | `widget_id`    | `String`   | `@map("widget_id") @db.Uuid`                                       |
| `tagId`       | `tag_id`       | `String`   | `@map("tag_id") @db.Uuid`                                          |
| `property`    | `property`     | `String`   | `@db.VarChar(100)`                                                 |
| `bindingType` | `binding_type` | `String`   | `@default("READ") @map("binding_type") @db.VarChar(50)`            |
| `config`      | `config`       | `Json`     | `@default("{}")`                                                   |
| `createdAt`   | `created_at`   | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`   | `updated_at`   | `DateTime` | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

Khóa/index khai báo trong Prisma:

```prisma
@@unique([widgetId, property], map: "uq_widget_bindings_widget_prop")
@@index([tagId], map: "idx_widget_bindings_tag_id")
@@index([widgetId], map: "idx_widget_bindings_widget_id")
```

## WidgetAction — widget_actions

Chuỗi hành động theo sự kiện của widget. `event`: `CLICK`, `LOAD`, `VALUE_CHANGE`, `INPUT_CHANGE`, `TIMER`. `action_type`: `NAVIGATE_SCREEN`, `OPEN_POPUP`, `CLOSE_POPUP`, `WRITE_TAG`, `RUN_SCRIPT`, và `LOGIN`, `LOGOUT`, `REGISTER`, `MANAGE_ACCOUNTS` (chỉ chạy ở runtime, cho màn hình đăng nhập do dự án thiết kế) (server chuẩn hoá và kiểm tra khi lưu `/design`). Các hành động cùng widget và sự kiện chạy tuần tự theo `sort_order`. `config` của `RUN_SCRIPT`: `{ assetId, function, args?, readTagIds?, writeTagIds? }`; `config` của `VALUE_CHANGE`: `{ tagIds?, debounceMs? }`. Target là chuỗi, không tự coi là foreign key.

| Field Prisma | Cột SQL       | Kiểu       | Khai báo                                                           |
| ------------ | ------------- | ---------- | ------------------------------------------------------------------ |
| `id`         | `id`          | `String`   | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`          |
| `widgetId`   | `widget_id`   | `String`   | `@map("widget_id") @db.Uuid`                                       |
| `event`      | `event`       | `String`   | `@db.VarChar(50)`                                                  |
| `action`     | `action_type` | `String`   | `@map("action_type") @db.VarChar(100)`                             |
| `target`     | `target`      | `String?`  | `@db.VarChar(255)`                                                 |
| `config`     | `config`      | `Json`     | `@default("{}")`                                                   |
| `sortOrder`  | `sort_order`  | `Int`      | `@default(0) @map("sort_order")`                                   |
| `createdAt`  | `created_at`  | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`  | `updated_at`  | `DateTime` | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

Khóa/index khai báo trong Prisma:

```prisma
@@index([widgetId], map: "idx_widget_actions_widget_id")
@@index([widgetId, event, sortOrder], map: "idx_widget_actions_widget_event_order")
```

## EventHandler — event_handlers

Chuỗi hành động theo sự kiện của màn hình (`SCREEN_OPEN`, `SCREEN_CLOSE`, `TIMER` với `config.intervalMs ≥ 1000`). `screen_id` vẫn nullable vì sự kiện cấp dự án cũ; migration 046 xóa các dòng đó và API bắt buộc `screenId`. Cùng mô hình hành động với `widget_actions`. Snapshot release lưu bảng này trong `eventHandlers`.

| Field Prisma | Cột SQL       | Kiểu       | Khai báo                                                           |
| ------------ | ------------- | ---------- | ------------------------------------------------------------------ |
| `id`         | `id`          | `String`   | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`          |
| `projectId`  | `project_id`  | `String`   | `@map("project_id") @db.Uuid`                                      |
| `screenId`   | `screen_id`   | `String?`  | `@map("screen_id") @db.Uuid`                                       |
| `event`      | `event`       | `String`   | `@db.VarChar(50)`                                                  |
| `action`     | `action_type` | `String`   | `@map("action_type") @db.VarChar(100)`                             |
| `target`     | `target`      | `String?`  | `@db.VarChar(255)`                                                 |
| `config`     | `config`      | `Json`     | `@default("{}")`                                                   |
| `sortOrder`  | `sort_order`  | `Int`      | `@default(0) @map("sort_order")`                                   |
| `createdAt`  | `created_at`  | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`  | `updated_at`  | `DateTime` | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

Khóa/index khai báo trong Prisma:

```prisma
@@index([projectId, screenId, event, sortOrder], map: "idx_event_handlers_scope_order")
@@index([screenId], map: "idx_event_handlers_screen_id")
```

## ProjectCodeAsset — project_code_assets

HTML/SCRIPT dùng chung trong project, quản lý revision.

| Field Prisma | Cột SQL      | Kiểu       | Khai báo                                                           |
| ------------ | ------------ | ---------- | ------------------------------------------------------------------ |
| `id`         | `id`         | `String`   | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`          |
| `projectId`  | `project_id` | `String`   | `@map("project_id") @db.Uuid`                                      |
| `kind`       | `kind`       | `String`   | `@db.VarChar(10)`                                                  |
| `name`       | `name`       | `String`   | `@db.VarChar(150)`                                                 |
| `source`     | `source`     | `String`   | —                                                                  |
| `revision`   | `revision`   | `Int`      | `@default(1)`                                                      |
| `createdAt`  | `created_at` | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`  | `updated_at` | `DateTime` | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

Khóa/index khai báo trong Prisma:

```prisma
@@unique([projectId, name])
```

## ProjectSymbol — project_symbols

Symbol widget có thể tái sử dụng trong editor hiện hành.

| Field Prisma  | Cột SQL       | Kiểu       | Khai báo                                                           |
| ------------- | ------------- | ---------- | ------------------------------------------------------------------ |
| `id`          | `id`          | `String`   | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`          |
| `projectId`   | `project_id`  | `String`   | `@map("project_id") @db.Uuid`                                      |
| `name`        | `name`        | `String`   | `@db.VarChar(150)`                                                 |
| `category`    | `category`    | `String?`  | `@db.VarChar(100)`                                                 |
| `description` | `description` | `String?`  | —                                                                  |
| `definition`  | `definition`  | `Json`     | —                                                                  |
| `revision`    | `revision`    | `Int`      | `@default(1)`                                                      |
| `createdAt`   | `created_at`  | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`   | `updated_at`  | `DateTime` | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

Khóa/index khai báo trong Prisma:

```prisma
@@unique([projectId, name])
```

## ScreenDocumentRow — screen_documents

Document JSON của screen; revision dùng optimistic concurrency ở API document.

| Field Prisma    | Cột SQL          | Kiểu       | Khai báo                                                           |
| --------------- | ---------------- | ---------- | ------------------------------------------------------------------ |
| `screenId`      | `screen_id`      | `String`   | `@id @map("screen_id") @db.Uuid`                                   |
| `schemaVersion` | `schema_version` | `Int`      | `@default(1) @map("schema_version")`                               |
| `revision`      | `revision`       | `Int`      | `@default(1)`                                                      |
| `document`      | `document`       | `Json`     | —                                                                  |
| `updatedById`   | `updated_by`     | `String?`  | `@map("updated_by") @db.Uuid`                                      |
| `createdAt`     | `created_at`     | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`     | `updated_at`     | `DateTime` | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

## ComponentDefinition — component_definitions

Definition template/composite thuộc project; builtins nằm trong code.

| Field Prisma  | Cột SQL       | Kiểu       | Khai báo                                                           |
| ------------- | ------------- | ---------- | ------------------------------------------------------------------ |
| `id`          | `id`          | `String`   | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`          |
| `projectId`   | `project_id`  | `String`   | `@map("project_id") @db.Uuid`                                      |
| `key`         | `key`         | `String`   | `@db.VarChar(128)`                                                 |
| `kind`        | `kind`        | `String`   | `@db.VarChar(20)`                                                  |
| `name`        | `name`        | `String`   | `@db.VarChar(150)`                                                 |
| `category`    | `category`    | `String`   | `@default("custom") @db.VarChar(50)`                               |
| `description` | `description` | `String?`  | —                                                                  |
| `archived`    | `archived`    | `Boolean`  | `@default(false)`                                                  |
| `origin`      | `origin`      | `String`   | `@default("USER") @db.VarChar(20)`                                 |
| `createdById` | `created_by`  | `String?`  | `@map("created_by") @db.Uuid`                                      |
| `createdAt`   | `created_at`  | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`   | `updated_at`  | `DateTime` | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

Khóa/index khai báo trong Prisma:

```prisma
@@unique([projectId, key], map: "uq_component_definitions_project_key")
@@index([projectId, archived], map: "idx_component_definitions_project")
```

## ComponentVersion — component_versions

Source/checksum theo version; SQL bảo vệ version PUBLISHED.

| Field Prisma    | Cột SQL         | Kiểu        | Khai báo                                                           |
| --------------- | --------------- | ----------- | ------------------------------------------------------------------ |
| `id`            | `id`            | `String`    | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`          |
| `definitionId`  | `definition_id` | `String`    | `@map("definition_id") @db.Uuid`                                   |
| `version`       | `version`       | `Int`       | —                                                                  |
| `status`        | `status`        | `String`    | `@default("DRAFT") @db.VarChar(20)`                                |
| `source`        | `source`        | `Json`      | —                                                                  |
| `checksum`      | `checksum`      | `String`    | `@db.VarChar(64)`                                                  |
| `createdById`   | `created_by`    | `String?`   | `@map("created_by") @db.Uuid`                                      |
| `publishedAt`   | `published_at`  | `DateTime?` | `@map("published_at") @db.Timestamptz(6)`                          |
| `publishedById` | `published_by`  | `String?`   | `@map("published_by") @db.Uuid`                                    |
| `createdAt`     | `created_at`    | `DateTime`  | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`     | `updated_at`    | `DateTime`  | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

Khóa/index khai báo trong Prisma:

```prisma
@@unique([definitionId, version], map: "uq_component_versions_definition_version")
@@index([definitionId, status], map: "idx_component_versions_definition_status")
```

## ProjectAsset — project_assets

Metadata file upload của project; file nằm ngoài PostgreSQL (`/uploads/projects/<id>/assets/`). `kind` là `IMAGE` (ảnh, luôn lưu WebP) hoặc `MODEL3D` (mô hình 3D của widget `MODEL_3D`: GLB, STL, OBJ lưu nguyên; STEP/IGES/BREP được chuyển sang GLB lúc upload, không giữ file gốc; `width`/`height` để trống).

| Field Prisma  | Cột SQL      | Kiểu       | Khai báo                                                  |
| ------------- | ------------ | ---------- | --------------------------------------------------------- |
| `id`          | `id`         | `String`   | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid` |
| `projectId`   | `project_id` | `String`   | `@map("project_id") @db.Uuid`                             |
| `name`        | `name`       | `String`   | `@db.VarChar(200)`                                        |
| `kind`        | `kind`       | `String`   | `@default("IMAGE") @db.VarChar(20)`                       |
| `url`         | `url`        | `String`   | `@db.VarChar(2048)`                                       |
| `mimeType`    | `mime_type`  | `String`   | `@map("mime_type") @db.VarChar(100)`                      |
| `size`        | `size`       | `Int`      | —                                                         |
| `width`       | `width`      | `Int?`     | —                                                         |
| `height`      | `height`     | `Int?`     | —                                                         |
| `createdById` | `created_by` | `String?`  | `@map("created_by") @db.Uuid`                             |
| `createdAt`   | `created_at` | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)`   |

Khóa/index khai báo trong Prisma:

```prisma
@@index([projectId, createdAt], map: "idx_project_assets_project_created")
```

## AgentConversation — agent_conversations

Hội thoại riêng của user trên screen.

| Field Prisma | Cột SQL      | Kiểu       | Khai báo                                                           |
| ------------ | ------------ | ---------- | ------------------------------------------------------------------ |
| `id`         | `id`         | `String`   | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`          |
| `screenId`   | `screen_id`  | `String`   | `@map("screen_id") @db.Uuid`                                       |
| `userId`     | `user_id`    | `String`   | `@map("user_id") @db.Uuid`                                         |
| `title`      | `title`      | `String?`  | `@db.VarChar(200)`                                                 |
| `createdAt`  | `created_at` | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`  | `updated_at` | `DateTime` | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

Khóa/index khai báo trong Prisma:

```prisma
@@index([screenId, userId, updatedAt], map: "idx_agent_conversations_screen_user_updated")
@@index([userId], map: "idx_agent_conversations_user_id")
```

## AgentMessage — agent_messages

Tin nhắn, proposal, plan, trạng thái apply; imageNames chỉ giữ tên ảnh.

| Field Prisma     | Cột SQL           | Kiểu        | Khai báo                                                |
| ---------------- | ----------------- | ----------- | ------------------------------------------------------- |
| `id`             | `id`              | `String`    | `@id @db.Uuid`                                          |
| `conversationId` | `conversation_id` | `String`    | `@map("conversation_id") @db.Uuid`                      |
| `role`           | `role`            | `String`    | `@db.VarChar(20)`                                       |
| `mode`           | `mode`            | `String`    | `@db.VarChar(20)`                                       |
| `content`        | `content`         | `String`    | —                                                       |
| `status`         | `status`          | `String`    | `@default("DONE") @db.VarChar(20)`                      |
| `error`          | `error`           | `String?`   | `@db.VarChar(2000)`                                     |
| `model`          | `model`           | `String?`   | `@db.VarChar(200)`                                      |
| `imageNames`     | `image_names`     | `Json`      | `@default("[]") @map("image_names")`                    |
| `selection`      | `selection`       | `Json`      | `@default("[]")`; id widget đang chọn khi gửi tin nhắn   |
| `readyToDesign`  | `ready_to_design` | `Boolean`   | `@default(false) @map("ready_to_design")`               |
| `designPrompt`   | `design_prompt`   | `String?`   | `@map("design_prompt")`                                 |
| `planId`         | `plan_id`         | `String?`   | `@unique @map("plan_id") @db.Uuid`                      |
| `planExpiresAt`  | `plan_expires_at` | `DateTime?` | `@map("plan_expires_at") @db.Timestamptz(6)`            |
| `planUsedAt`     | `plan_used_at`    | `DateTime?` | `@map("plan_used_at") @db.Timestamptz(6)`               |
| `proposal`       | `proposal`        | `Json?`     | —                                                       |
| `proposalState`  | `proposal_state`  | `String?`   | `@map("proposal_state") @db.VarChar(20)`                |
| `appliedAt`      | `applied_at`      | `DateTime?` | `@map("applied_at") @db.Timestamptz(6)`                 |
| `createdAt`      | `created_at`      | `DateTime`  | `@default(now()) @map("created_at") @db.Timestamptz(6)` |

Khóa/index khai báo trong Prisma:

```prisma
@@index([conversationId, createdAt], map: "idx_agent_messages_conversation_created")
```

## ProjectRuntimeRole — project_runtime_roles

Vai trò vận hành theo project (dữ liệu thiết kế): mã quyền runtime và màn hình mở đầu. Được chép vào `snapshot.runtimeAccess` khi xuất bản; runtime áp dụng bản của release đang chạy. Tài khoản runtime tham chiếu `id` của role mà không có khóa ngoại (chúng nằm ở schema của project, xem bên dưới).

| Field Prisma      | Cột SQL             | Kiểu       | Khai báo                                                           |
| ----------------- | ------------------- | ---------- | ------------------------------------------------------------------ |
| `id`              | `id`                | `String`   | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`          |
| `projectId`       | `project_id`        | `String`   | `@map("project_id") @db.Uuid`                                      |
| `code`            | `code`              | `String`   | `@db.VarChar(50)`                                                  |
| `name`            | `name`              | `String`   | `@db.VarChar(100)`                                                 |
| `description`     | `description`       | `String?`  | `@db.VarChar(500)`                                                 |
| `permissions`     | `permissions`       | `String[]` | `@default([])` — `tags.write`, `alarms.ack`, `users.view`, `users.manage` |
| `startupScreenId` | `startup_screen_id` | `String?`  | `@map("startup_screen_id") @db.Uuid` → `screens.id` (SetNull)      |
| `isSystem`        | `is_system`         | `Boolean`  | `@default(false) @map("is_system")` — role mặc định, không xóa được |
| `sortOrder`       | `sort_order`        | `Int`      | `@default(0) @map("sort_order")`                                   |
| `createdAt`       | `created_at`        | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`       | `updated_at`        | `DateTime` | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

Khóa/index khai báo trong Prisma:

```prisma
@@unique([projectId, code], map: "uq_project_runtime_roles_project_code")
@@index([projectId, sortOrder], map: "idx_project_runtime_roles_project_sort")
```

## Schema runtime của project — proj_&lt;id&gt;

Mỗi project có một schema PostgreSQL riêng `proj_<project id bỏ dấu ->` chứa dữ liệu runtime, ngoài Prisma. Schema được tạo cùng project (và khi import), bị xóa cùng project, và được `RuntimeStoreService` nâng version khi server khởi động (`designer-server/src/modules/runtime-store/runtime-schema.ts`, bảng `_schema_migrations`). Migration 042 tạo version 1 cho các project có sẵn và chép tài khoản cũ sang (`username` thành `employee_code` viết hoa, `DISABLED` thành `LOCKED`; refresh token còn hạn được giữ, mỗi session cũ thành một token family).

| Bảng             | Cột                                                                                                                                  | Ghi chú                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `users`          | `id`, `employee_code` (unique), `password_hash` (bcrypt), `department`, `workshop`, `role_id`, `status`, `token_version`, `created_at`, `updated_at` | `status`: `PENDING` \| `ACTIVE` \| `LOCKED`. Tăng `token_version` (khóa, đổi mật khẩu) làm mất hiệu lực access token cũ. |
| `refresh_tokens` | `id`, `user_id` → `users` (Cascade), `family_id`, `token_hash` (unique, SHA-256), `expires_at`, `used_at`, `created_at`               | Xoay vòng trong một family; dùng lại token đã dùng sẽ xóa cả family.                    |
| `auth_events`    | `id`, `user_id` → `users` (SetNull), `employee_code`, `action`, `ip_address`, `detail` (JSONB), `created_at`                          | `login`, `login_failed`, `register`, `preview_login`, `account_updated`; đếm `login_failed` để chặn dò mật khẩu. |
| `_schema_migrations` | `version`, `applied_at`                                                                                                          | Version đã áp dụng của schema project.                                                  |

## ProjectDatabaseConnection — project_database_connections

Kết nối PostgreSQL/MySQL/SQL Server ngoài, cấu hình và test; mật khẩu mã hóa.

| Field Prisma           | Cột SQL                  | Kiểu        | Khai báo                                                           |
| ---------------------- | ------------------------ | ----------- | ------------------------------------------------------------------ |
| `id`                   | `id`                     | `String`    | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`          |
| `projectId`            | `project_id`             | `String`    | `@map("project_id") @db.Uuid`                                      |
| `name`                 | `name`                   | `String`    | `@db.VarChar(150)`                                                 |
| `nameKey`              | `name_key`               | `String`    | `@map("name_key") @db.VarChar(150)`                                |
| `type`                 | `type`                   | `String`    | `@db.VarChar(20)`                                                  |
| `host`                 | `host`                   | `String`    | `@db.VarChar(253)`                                                 |
| `port`                 | `port`                   | `Int`       | —                                                                  |
| `databaseName`         | `database_name`          | `String`    | `@map("database_name") @db.VarChar(128)`                           |
| `username`             | `username`               | `String`    | `@db.VarChar(128)`                                                 |
| `encryptedPassword`    | `encrypted_password`     | `String`    | `@map("encrypted_password")`                                       |
| `encryptionVersion`    | `encryption_version`     | `Int`       | `@default(1) @map("encryption_version") @db.SmallInt`              |
| `tlsEnabled`           | `tls_enabled`            | `Boolean`   | `@default(false) @map("tls_enabled")`                              |
| `tlsVerifyCertificate` | `tls_verify_certificate` | `Boolean`   | `@default(true) @map("tls_verify_certificate")`                    |
| `connectTimeoutMs`     | `connect_timeout_ms`     | `Int`       | `@default(10000) @map("connect_timeout_ms")`                       |
| `configVersion`        | `config_version`         | `Int`       | `@default(1) @map("config_version")`                               |
| `lastTestStatus`       | `last_test_status`       | `String?`   | `@map("last_test_status") @db.VarChar(20)`                         |
| `lastTestedAt`         | `last_tested_at`         | `DateTime?` | `@map("last_tested_at") @db.Timestamptz(6)`                        |
| `lastTestDurationMs`   | `last_test_duration_ms`  | `Int?`      | `@map("last_test_duration_ms")`                                    |
| `lastTestErrorCode`    | `last_test_error_code`   | `String?`   | `@map("last_test_error_code") @db.VarChar(50)`                     |
| `createdAt`            | `created_at`             | `DateTime`  | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`            | `updated_at`             | `DateTime`  | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

Khóa/index khai báo trong Prisma:

```prisma
@@unique([projectId, nameKey], map: "uq_project_database_connections_project_name_key")
@@index([projectId, name, id], map: "idx_project_database_connections_project_name")
```

## TagAlarm — tag_alarms

Điều kiện báo động của một biến. `kind`: HIHI, HI, LO, LOLO (dùng `limit_value`), ON, OFF, EQ, NE (dùng `limit_text` hoặc `limit_value`). `deadband` là vùng trễ khi hết báo động, `delay_ms` là thời gian điều kiện phải giữ trước khi báo, `priority` từ 1 (khẩn) đến 4 (thấp). Xoá cascade theo `projects` và `tags`. Index: `project_id`, `tag_id`.

| Field Prisma | Cột SQL       | Kiểu       | Khai báo                                                           |
| ------------ | ------------- | ---------- | ------------------------------------------------------------------ |
| `id`         | `id`          | `String`   | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid`          |
| `projectId`  | `project_id`  | `String`   | `@map("project_id") @db.Uuid`                                      |
| `tagId`      | `tag_id`      | `String`   | `@map("tag_id") @db.Uuid`                                          |
| `kind`       | `kind`        | `String`   | `@db.VarChar(20)`                                                  |
| `limit`      | `limit_value` | `Float?`   | `@map("limit_value")`                                              |
| `limitText`  | `limit_text`  | `String?`  | `@map("limit_text") @db.VarChar(200)`                              |
| `deadband`   | `deadband`    | `Float`    | `@default(0)`                                                      |
| `delayMs`    | `delay_ms`    | `Int`      | `@default(0) @map("delay_ms")`                                     |
| `priority`   | `priority`    | `Int`      | `@default(2)`                                                      |
| `message`    | `message`     | `String`   | `@db.VarChar(500)`                                                 |
| `enabled`    | `enabled`     | `Boolean`  | `@default(true)`                                                   |
| `createdAt`  | `created_at`  | `DateTime` | `@default(now()) @map("created_at") @db.Timestamptz(6)`            |
| `updatedAt`  | `updated_at`  | `DateTime` | `@default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)` |

## AlarmEvent — alarm_events

Mỗi lần báo động: `tag_id` (biến tại thời điểm báo, không có FK), `raised_at`, `cleared_at` (null khi đang báo), `acked_at`/`acked_by` (null khi chưa xác nhận), `priority`, `message` và `value` (JSONB) chụp lại tại thời điểm báo. Xoá cascade theo `projects` và `tag_alarms`. Index: `(project_id, raised_at DESC)`, `(project_id, cleared_at, acked_at)`, `alarm_id`.

## TagSample — tag_samples

Mẫu lịch sử: khoá chính `(tag_id, ts)`, `value_num` (số/bool) hoặc `value_text`, `quality`. Không có foreign key, để ghi nhanh; dữ liệu cũ hơn `HISTORY_RETENTION_DAYS` bị dọn mỗi giờ. Index: `ts`.

## InternalVariableValue — internal_variable_values

Giá trị hiện tại của biến nội bộ, một dòng cho mỗi biến đã được ghi (chưa có dòng nghĩa là `null`). Khóa chính `tag_id` (FK → `tags.id`, cascade khi xóa tag), `datasource_id` (không có FK; dùng để nạp và xóa theo datasource), `value` (JSONB, NULL khi giá trị là `null`), `quality`, `value_timestamp`, `updated_at` (thời điểm server lưu, là `readAt` của giá trị). Server nạp mỗi datasource một lần rồi phục vụ từ bộ nhớ (`InternalVariableStore`). Thêm ở 044; trước đó giá trị nằm trong Redis. Index: `datasource_id`.

## AuditLog — audit_logs

Nhật ký kiểm toán: `action` (ví dụ `tag.write`, `auth.login_failed`, `release.publish`), `actor`, `user_id`, `project_id`, `target`, `detail` (JSONB), `ip`, `created_at`. Không có foreign key, để giữ nhật ký khi xoá tài khoản hoặc dự án. Index: `(created_at DESC)`, `(project_id, created_at DESC)`, `action`.
