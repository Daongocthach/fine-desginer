# Quan hệ database

Sơ đồ phân nhóm và bảng quan hệ dưới đây được đối chiếu với [Prisma schema](../../designer-server/prisma/schema.prisma). Chi tiết scalar field/index ở [database-schema.md](database-schema.md).

```text
roles ─ role_permissions ─ permissions
  │
users ─ auth_sessions ─ refresh_tokens
  ├─ personal_access_tokens
  ├─ projects ─ project_members ─ users
  │    ├─ screens ─ screen_documents
  │    │    ├─ event_handlers (screen_id; null = cấp dự án)
  │    │    ├─ widgets ─ widget_bindings ─ tags ─ datasources (theo project)
  │    │    │    ├─ widget_actions
  │    │    │    └─ widget_translations ─ project_languages
  │    │    └─ agent_conversations ─ agent_messages
  │    ├─ project_publications (active publication là liên kết riêng)
  │    ├─ component_definitions ─ component_versions
  │    ├─ project_assets / project_code_assets / project_symbols
  │    ├─ project_database_connections
  │    └─ project_runtime_roles ─ project_runtime_users
  │                                  └─ project_runtime_sessions
  │                                       └─ project_runtime_refresh_tokens
  └─ agent_conversations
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
| `project_symbols`                | `projectId` (project)                       | `projects` → `id`                         | Không    | Cascade           |
| `screen_documents`               | `screenId` (screen)                         | `screens` → `id`                          | Không    | Cascade           |
| `component_definitions`          | `projectId` (project)                       | `projects` → `id`                         | Không    | Cascade           |
| `component_versions`             | `definitionId` (definition)                 | `component_definitions` → `id`            | Không    | Cascade           |
| `project_assets`                 | `projectId` (project)                       | `projects` → `id`                         | Không    | Cascade           |
| `agent_conversations`            | `screenId` (screen)                         | `screens` → `id`                          | Không    | Cascade           |
| `agent_conversations`            | `userId` (user)                             | `users` → `id`                            | Không    | Cascade           |
| `agent_messages`                 | `conversationId` (conversation)             | `agent_conversations` → `id`              | Không    | Cascade           |
| `project_runtime_roles`          | `projectId` (project)                       | `projects` → `id`                         | Không    | Cascade           |
| `project_runtime_users`          | `projectId` (project)                       | `projects` → `id`                         | Không    | Cascade           |
| `project_runtime_users`          | `roleId` (role)                             | `project_runtime_roles` → `id`            | Không    | Restrict          |
| `project_runtime_sessions`       | `userId` (user)                             | `project_runtime_users` → `id`            | Không    | Cascade           |
| `project_runtime_refresh_tokens` | `sessionId` (session)                       | `project_runtime_sessions` → `id`         | Không    | Cascade           |
| `project_database_connections`   | `projectId` (project)                       | `projects` → `id`                         | Không    | Cascade           |

## Cardinality và liên kết không có FK

- Screen có tối đa một ScreenDocumentRow, dùng screenId làm PK/FK.
- Project/member, project/locale, widget/property/locale, definition/version và project/runtime username có unique key tương ứng.
- Project có nhiều publications, đồng thời activePublicationId trỏ một publication. Default runtime role là liên kết tùy chọn riêng với runtime roles.
- Widget parent là self-relation, onDelete SetNull; widget thuộc screen và definition.
- Tham chiếu component/tag/asset/screen trong JSON document và action target không phải tất cả đều là FK SQL; service phải kiểm tra project ownership và tính hợp lệ.
- createdBy/updatedBy dạng UUID không mặc nhiên có FK tới users.

## Tác động xóa

Theo schema mới, xóa project cascade cả datasource thuộc project và các phiên runtime qua runtime users. Xóa datasource cascade tag và binding liên quan; composite FK giới hạn tag cùng project. datasource_legacy_ids giữ mapping ID lịch sử cho snapshot/component bất biến. Xóa widget cascade action/binding/translation và bỏ liên kết parent của con theo FK; tính nhất quán document cần xử lý qua service.

Xóa role hệ thống đang được user sử dụng bị Restrict; runtime role có user cũng bị Restrict. Owner relation của project là bắt buộc; không tự xóa user sở hữu project bằng cascade. Partial index và trigger bổ sung nằm trong SQL migrations, không thể suy ra hết từ sơ đồ này.
