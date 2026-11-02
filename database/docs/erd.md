# Quan hệ database

Sơ đồ phân nhóm và bảng quan hệ dưới đây được đối chiếu với [Prisma schema](../../designer-server/prisma/schema.prisma). Chi tiết scalar field/index ở [database-schema.md](database-schema.md).

```text
roles ─ role_permissions ─ permissions
  │
users ─ auth_sessions ─ refresh_tokens
  ├─ personal_access_tokens
  ├─ projects ─ project_members ─ users
  │    ├─ project_languages / project_glossary_terms
  │    ├─ screens ─ screen_documents
  │    │    ├─ event_handlers (screen_id; null = sự kiện dự án cũ, đã bỏ)
  │    │    ├─ widgets ─ widget_bindings ─ tags ─ datasources (theo project)
  │    │    │    ├─ widget_actions
  │    │    │    └─ widget_translations ─ project_languages
  │    │    └─ agent_conversations ─ agent_messages
  │    ├─ project_publications (active publication là liên kết riêng)
  │    ├─ component_definitions ─ component_versions
  │    ├─ project_assets / project_code_assets / project_symbols
  │    ├─ project_database_connections
  │    ├─ project_runtime_roles (startup_screen_id → screens)
  │    ├─ tag_alarms (→ tags) ─ alarm_events
  │    └─ internal_variable_values (→ tags)
  └─ agent_conversations

Không có FK (ghi nhanh / giữ khi xóa): tag_samples (tag_id), audit_logs (project_id, user_id)

Schema riêng của mỗi project (ngoài Prisma, không có FK sang public):
proj_<id>.users ─ refresh_tokens
           └─ auth_events
```

## Foreign key

Mỗi hàng mô tả phía chứa FK → model được tham chiếu. Nullable có nghĩa FK có thể rỗng; không có nghĩa xóa luôn SET NULL. `Mặc định Prisma` nghĩa relation không khai báo onDelete; phải đọc migration SQL để biết ràng buộc đã cài trên database.

| Bảng chứa FK                     | Field quan hệ                               | Tham chiếu                                | Nullable | onDelete khai báo |
| -------------------------------- | ------------------------------------------- | ----------------------------------------- | -------- | ----------------- |
| `users`                          | `role` (accessRole)                         | `roles` → `code`                          | Không    | Restrict          |
| `role_permissions`               | `roleId` (role)                             | `roles` → `id`                            | Không    | Cascade           |
| `role_permissions`               | `permissionId` (permission)                 | `permissions` → `id`                      | Không    | Cascade           |
| `auth_sessions`                  | `userId` (user)                             | `users` → `id`                            | Không    | Cascade           |
| `refresh_tokens`                 | `sessionId` (session)                       | `auth_sessions` → `id`                    | Không    | Cascade           |
| `personal_access_tokens`         | `userId` (user)                             | `users` → `id`                            | Không    | Cascade           |
| `projects`                       | `ownerId` (owner)                           | `users` → `id`                            | Không    | Mặc định Prisma   |
| `projects`                       | `activePublicationId` (activePublication)   | `project_publications` → `id`             | Có       | SetNull           |
| `projects`                       | `runtimeDefaultRoleId` (runtimeDefaultRole) | `project_runtime_roles` → `id`            | Có       | SetNull           |
| `project_publications`           | `projectId` (project)                       | `projects` → `id`                         | Không    | Cascade           |
| `project_members`                | `projectId` (project)                       | `projects` → `id`                         | Không    | Cascade           |
| `project_members`                | `userId` (user)                             | `users` → `id`                            | Không    | Cascade           |
| `project_languages`              | `projectId` (project)                       | `projects` → `id`                         | Không    | Cascade           |
| `project_glossary_terms`         | `projectId` (project)                       | `projects` → `id`                         | Không    | Cascade           |
| `datasources`                    | `projectId` (project)                       | `projects` → `id`                         | Không    | Cascade           |
| `datasource_legacy_ids`          | `projectId, datasourceId` (datasource)      | `datasources` → `projectId, id`           | Không    | Cascade           |
| `tags`                           | `projectId` (project)                       | `projects` → `id`                         | Không    | Cascade           |
| `tags`                           | `projectId, datasourceId` (datasource)      | `datasources` → `projectId, id`           | Không    | Cascade           |
| `screens`                        | `projectId` (project)                       | `projects` → `id`                         | Không    | Cascade           |
| `widgets`                        | `type` (definition)                         | `widget_definitions` → `type`             | Không    | Restrict          |
| `widgets`                        | `screenId` (screen)                         | `screens` → `id`                          | Không    | Cascade           |
| `widgets`                        | `parentWidgetId` (parent)                   | `widgets` → `id`                          | Có       | SetNull           |
| `widget_translations`            | `widgetId` (widget)                         | `widgets` → `id`                          | Không    | Cascade           |
| `widget_translations`            | `projectId, locale` (language)              | `project_languages` → `projectId, locale` | Không    | Cascade           |
| `widget_bindings`                | `widgetId` (widget)                         | `widgets` → `id`                          | Không    | Cascade           |
| `widget_bindings`                | `tagId` (tag)                               | `tags` → `id`                             | Không    | Cascade           |
| `widget_actions`                 | `widgetId` (widget)                         | `widgets` → `id`                          | Không    | Cascade           |
| `event_handlers`                 | `projectId` (project)                       | `projects` → `id`                         | Không    | Cascade           |
| `event_handlers`                 | `screenId` (screen)                         | `screens` → `id`                          | Có       | Cascade           |
| `project_code_assets`            | `projectId` (project)                       | `projects` → `id`                         | Không    | Cascade           |
| `projects`                       | `startupScriptId` (startupScript)           | `project_code_assets` → `id`              | Có       | SetNull           |
| `project_symbols`                | `projectId` (project)                       | `projects` → `id`                         | Không    | Cascade           |
| `screen_documents`               | `screenId` (screen)                         | `screens` → `id`                          | Không    | Cascade           |
| `component_definitions`          | `projectId` (project)                       | `projects` → `id`                         | Không    | Cascade           |
| `component_versions`             | `definitionId` (definition)                 | `component_definitions` → `id`            | Không    | Cascade           |
| `project_assets`                 | `projectId` (project)                       | `projects` → `id`                         | Không    | Cascade           |
| `agent_conversations`            | `screenId` (screen)                         | `screens` → `id`                          | Không    | Cascade           |
| `agent_conversations`            | `userId` (user)                             | `users` → `id`                            | Không    | Cascade           |
| `agent_messages`                 | `conversationId` (conversation)             | `agent_conversations` → `id`              | Không    | Cascade           |
| `project_runtime_roles`          | `projectId` (project)                       | `projects` → `id`                         | Không    | Cascade           |
| `project_runtime_roles`          | `startupScreenId` (startupScreen)           | `screens` → `id`                          | Có       | SetNull           |
| `projects`                       | `runtimeLoginScreenId` (runtimeLoginScreen) | `screens` → `id`                          | Có       | SetNull           |
| `project_database_connections`   | `projectId` (project)                       | `projects` → `id`                         | Không    | Cascade           |
| `tag_alarms`                     | `projectId` (project)                       | `projects` → `id`                         | Không    | Cascade           |
| `tag_alarms`                     | `tagId` (tag)                               | `tags` → `id`                             | Không    | Cascade           |
| `alarm_events`                   | `projectId` (project)                       | `projects` → `id`                         | Không    | Cascade           |
| `alarm_events`                   | `alarmId` (alarm)                           | `tag_alarms` → `id`                       | Không    | Cascade           |
| `internal_variable_values`       | `tagId` (tag)                               | `tags` → `id`                             | Không    | Cascade           |

## Cardinality và liên kết không có FK

- Screen có tối đa một ScreenDocumentRow, dùng screenId làm PK/FK.
- Project/member, project/locale, widget/property/locale, definition/version và project/runtime role code có unique key tương ứng; tài khoản runtime nằm ở `proj_<id>.users` với `employee_code` unique.
- Project có nhiều publications, đồng thời activePublicationId trỏ một publication. Default runtime role là liên kết tùy chọn riêng với runtime roles.
- Widget parent là self-relation, onDelete SetNull; widget thuộc screen và definition.
- Tham chiếu component/tag/asset/screen trong JSON document và action target không phải tất cả đều là FK SQL; service phải kiểm tra project ownership và tính hợp lệ.
- createdBy/updatedBy dạng UUID không mặc nhiên có FK tới users.
- `alarm_events.tag_id`, `tag_samples.tag_id`, `audit_logs.project_id`/`user_id` và `role_id` của tài khoản runtime không có FK. `tag_samples` được dọn theo `HISTORY_RETENTION_DAYS`, `alarm_events` theo `ALARM_RETENTION_DAYS`, `audit_logs` theo `AUDIT_RETENTION_DAYS`.

## Tác động xóa

Theo schema mới, xóa project cascade cả datasource, cảnh báo và runtime role thuộc project; schema `proj_<id>` (tài khoản, refresh token, auth_events) bị `DROP SCHEMA … CASCADE` trong cùng transaction (RuntimeStore). Xóa datasource cascade tag và binding liên quan; composite FK giới hạn tag cùng project. datasource_legacy_ids giữ mapping ID lịch sử cho snapshot/component bất biến. Xóa widget cascade action/binding/translation và bỏ liên kết parent của con theo FK; tính nhất quán document cần xử lý qua service.

Xóa role hệ thống đang được user sử dụng bị Restrict; runtime role không có FK từ tài khoản: service từ chối (409) xóa role mặc định, role còn tài khoản, hoặc role cuối cùng. Owner relation của project là bắt buộc; không tự xóa user sở hữu project bằng cascade. Partial index và trigger bổ sung nằm trong SQL migrations, không thể suy ra hết từ sơ đồ này.
