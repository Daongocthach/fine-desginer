# Entity Relationship Diagram (ERD) - FINE Designer

Hệ thống thiết kế giao diện điều khiển và giám sát thu thập dữ liệu công nghiệp (Web SCADA / HMI Designer) phiên bản V1.

```mermaid
erDiagram
    USERS {
        uuid id PK
        varchar username UK
        text password_hash
        varchar display_name
        varchar role FK
        varchar status
        timestamptz created_at
        timestamptz updated_at
    }

    ROLES {
        uuid id PK
        varchar code UK
        varchar name
        text description
        boolean is_system
        timestamptz created_at
        timestamptz updated_at
    }

    PERMISSIONS {
        uuid id PK
        varchar code UK
        varchar name
        text description
        varchar group
        boolean is_system
        timestamptz created_at
        timestamptz updated_at
    }

    ROLE_PERMISSIONS {
        uuid role_id PK,FK
        uuid permission_id PK,FK
        timestamptz created_at
    }

    PROJECTS {
        uuid id PK
        varchar code UK
        varchar name
        text description
        varchar thumbnail_url
        uuid owner_id FK
        ProjectStatus status
        timestamptz published_at
        int screen_width
        int screen_height
        timestamptz created_at
        timestamptz updated_at
    }

    PROJECT_LANGUAGES {
        uuid id PK
        uuid project_id FK
        varchar locale
        varchar display_name
        boolean is_default
        timestamptz created_at
        timestamptz updated_at
    }

    PROJECT_PUBLICATIONS {
        uuid id PK
        uuid project_id FK
        integer sequence
        varchar version
        integer format
        jsonb snapshot
        varchar status "QUEUED|BUILDING|READY|FAILED|LEGACY"
        boolean activate_on_ready
        integer build_attempts
        varchar build_error
        timestamptz build_lease_until
        varchar build_worker
        varchar runtime_version
        varchar artifact_checksum
        bigint artifact_size
        jsonb package_data
        timestamptz created_at
    }

    WIDGET_TRANSLATIONS {
        uuid id PK
        uuid project_id FK
        uuid widget_id FK
        varchar property
        varchar locale FK
        text value
        TranslationStatus status
        text source_value
        timestamptz created_at
        timestamptz updated_at
    }

    PROJECT_MEMBERS {
        uuid id PK
        uuid project_id FK
        uuid user_id FK
        varchar permission
        timestamptz created_at
    }

    DATASOURCES {
        uuid id PK
        varchar external_id
        varchar name
        type varchar
        varchar status
        jsonb config
        timestamptz created_at
        timestamptz updated_at
    }

    TAGS {
        uuid id PK
        uuid project_id FK
        uuid datasource_id FK
        varchar external_id
        varchar name
        varchar address
        varchar data_type
        varchar access
        varchar unit
        jsonb config
        timestamptz created_at
        timestamptz updated_at
    }

    SCREENS {
        uuid id PK
        uuid project_id FK
        varchar name
        varchar type
        integer width
        integer height
        boolean is_startup
        varchar background
        jsonb config
        integer design_version
        timestamptz created_at
        timestamptz updated_at
    }

    WIDGET_DEFINITIONS {
        varchar type PK
        varchar name
        varchar category
        varchar icon
        double_precision default_width
        double_precision default_height
        jsonb default_config
        jsonb property_schema
        boolean is_active
        integer sort_order
        timestamptz created_at
        timestamptz updated_at
    }

    WIDGETS {
        uuid id PK
        uuid screen_id FK
        varchar type
        varchar name
        uuid parent_widget_id FK
        double_precision x
        double_precision y
        double_precision width
        double_precision height
        double_precision rotation
        integer z_index
        boolean visible
        boolean locked
        jsonb config
        timestamptz created_at
        timestamptz updated_at
    }

    WIDGET_BINDINGS {
        uuid id PK
        uuid widget_id FK
        uuid tag_id FK
        varchar property
        varchar binding_type
        jsonb config
        timestamptz created_at
        timestamptz updated_at
    }

    WIDGET_ACTIONS {
        uuid id PK
        uuid widget_id FK
        varchar event
        varchar action_type
        varchar target
        jsonb config
        timestamptz created_at
        timestamptz updated_at
    }

    ROLES ||--o{ USERS : "assigned (RESTRICT)"
    ROLES ||--o{ ROLE_PERMISSIONS : "grants (CASCADE)"
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : "included (CASCADE)"
    USERS ||--o{ PROJECTS : "owns (RESTRICT)"
    USERS ||--o{ PROJECT_MEMBERS : "joins (CASCADE)"
    PROJECTS ||--o{ PROJECT_MEMBERS : "has (CASCADE)"
    PROJECTS ||--o{ PROJECT_PUBLICATIONS : "publishes (CASCADE)"
    PROJECTS ||--o{ PROJECT_RUNTIME_ROLES : "defines (CASCADE)"
    PROJECTS ||--o{ PROJECT_RUNTIME_USERS : "has (CASCADE)"
    PROJECT_RUNTIME_ROLES ||--o{ PROJECT_RUNTIME_USERS : "assigned (RESTRICT)"
    PROJECT_RUNTIME_USERS ||--o{ PROJECT_RUNTIME_SESSIONS : "signs in (CASCADE)"
    PROJECT_RUNTIME_SESSIONS ||--o{ PROJECT_RUNTIME_REFRESH_TOKENS : "rotates (CASCADE)"
    PROJECTS ||--o{ PROJECT_LANGUAGES : "configures (CASCADE)"
    PROJECT_LANGUAGES ||--o{ WIDGET_TRANSLATIONS : "localizes (CASCADE)"

    PROJECTS ||--o{ TAGS : "owns (CASCADE)"
    DATASOURCES ||--o{ TAGS : "provides (CASCADE)"

    PROJECTS ||--o{ SCREENS : "has (CASCADE)"
    SCREENS ||--o{ WIDGETS : "contains (CASCADE)"
    WIDGET_DEFINITIONS ||--o{ WIDGETS : "defines (RESTRICT)"
    WIDGETS ||--o{ WIDGETS : "groups (SET NULL)"

    WIDGETS ||--o{ WIDGET_BINDINGS : "has (CASCADE)"
    TAGS ||--o{ WIDGET_BINDINGS : "binds (CASCADE)"

    WIDGETS ||--o{ WIDGET_ACTIONS : "has (CASCADE)"
    WIDGETS ||--o{ WIDGET_TRANSLATIONS : "translated by (CASCADE)"
```

## Giải thích quan hệ và tính toàn vẹn (Integrity & Cascade Strategy)

1. **USERS ↔ PROJECTS**:
   - Khóa ngoại `projects.owner_id` sử dụng **`ON DELETE RESTRICT`**. Khi xóa người dùng sở hữu dự án, PostgreSQL sẽ chặn hành động để ngăn chặn mất mát dữ liệu nghiêm trọng cho cả dự án công nghiệp. Phải chuyển giao quyền sở hữu (transfer ownership) hoặc xóa dự án có chủ đích trước.
2. **PROJECTS ↔ PROJECT_MEMBERS**:
   - `project_members` liên kết N-N giữa Users và Projects với vai trò cấp quyền (`VIEW`, `EDIT`, `ADMIN`). Ràng buộc duy nhất `(project_id, user_id)`. Xóa Project hoặc User sẽ **`CASCADE`** dọn dẹp các bản ghi thành viên tương ứng.
3. **DATASOURCES ↔ TAGS ↔ PROJECTS (Kết nối dùng chung, biến theo project)**:
   - `datasources` là kết nối toàn hệ thống, không thuộc project (migration 019 bỏ `gateways` và `project_datasources`).
   - Mỗi project tự tạo `tags` trên kết nối; `tags.project_id` xác định project sở hữu, `UNIQUE (project_id, datasource_id, external_id)`.
   - Xóa `datasources` sẽ **`CASCADE`** xóa tags của mọi project trên kết nối đó, rồi xóa `widget_bindings` đến các tags này.
   - Xóa `projects` sẽ **`CASCADE`** xóa tags của project; kết nối vẫn được giữ.
4. **PROJECTS ↔ SCREENS ↔ WIDGETS (Cây giao diện HMI)**:
   - Xóa `projects` sẽ **`CASCADE`** xóa toàn bộ `screens` (màn hình hiển thị).
   - Xóa `screens` sẽ **`CASCADE`** xóa toàn bộ `widgets` (phần tử đồ họa) nằm trên màn hình đó.
5. **WIDGET_DEFINITIONS ↔ WIDGETS**:
   - Catalog định nghĩa category, kích thước, config và property schema mặc định của từng loại Widget.
   - Loại đang được instance sử dụng không thể xóa (`ON DELETE RESTRICT`); dùng `is_active = false` để ngăn tạo mới.
   - Widget con tham chiếu Group/Panel qua `parent_widget_id`; xóa cha chỉ đưa con về root (`ON DELETE SET NULL`).
6. **WIDGETS ↔ WIDGET_BINDINGS ↔ TAGS & WIDGET_ACTIONS**:
   - `widget_bindings` liên kết thuộc tính của Widget (ví dụ: giá trị kim đồng hồ `value`, màu sắc `color`) với Tag dữ liệu PLC.
   - Nếu Widget bị xóa: **`CASCADE`** xóa các binding và action của widget đó.
   - Nếu Tag bị xóa: **`CASCADE`** xóa các binding tham chiếu đến Tag đó để đảm bảo không còn liên kết rác mồ côi (orphaned bindings).

7. **PROJECTS ↔ PROJECT_LANGUAGES ↔ WIDGET_TRANSLATIONS**:
   - Mỗi project có các locale duy nhất và tối đa một locale mặc định; project hiện có được backfill `vi`.
   - `widget_translations` tham chiếu đồng thời widget và locale thuộc đúng project; trigger kiểm tra chuỗi widget → screen → project ở mọi insert/update. `source_value` cùng `status` hỗ trợ phát hiện stale và bảo vệ bản dịch `MANUAL` khỏi AI overwrite mặc định.
   - Xóa project, language hoặc widget sẽ **`CASCADE`** dọn bản dịch liên quan.

### Shared project code

```mermaid
erDiagram
    PROJECTS ||--o{ PROJECT_CODE_ASSETS : owns
    PROJECT_CODE_ASSETS {
        uuid id PK
        uuid project_id FK
        varchar kind
        varchar name
        text source
        int revision
        timestamptz created_at
        timestamptz updated_at
    }
```

Widget `config.htmlAssetId` / `config.scriptAssetId` references are validated JSON
links, not relational FK columns. Triggers enforce matching project/kind and block
asset deletion while widgets reference it. Project deletion cascades to code assets.

### Project symbols
```mermaid
erDiagram
    PROJECTS ||--o{ PROJECT_SYMBOLS : owns
    PROJECT_SYMBOLS {
        uuid id PK
        uuid project_id FK
        varchar name
        varchar category
        text description
        jsonb definition
        int revision
        timestamptz created_at
        timestamptz updated_at
    }
```
Symbols are copied into screens on insert; screens keep no reference to them.
Project deletion cascades to symbols.

### Designer AI assistant chats
```mermaid
erDiagram
    SCREENS ||--o{ AGENT_CONVERSATIONS : "has (CASCADE)"
    USERS ||--o{ AGENT_CONVERSATIONS : "owns (CASCADE)"
    AGENT_CONVERSATIONS ||--o{ AGENT_MESSAGES : "contains (CASCADE)"
    AGENT_CONVERSATIONS {
        uuid id PK
        uuid screen_id FK
        uuid user_id FK
        varchar title
        timestamptz created_at
        timestamptz updated_at
    }
    AGENT_MESSAGES {
        uuid id PK
        uuid conversation_id FK
        varchar role
        varchar mode
        text content
        varchar status
        varchar error
        varchar model
        jsonb image_names
        boolean ready_to_design
        text design_prompt
        uuid plan_id UK
        timestamptz plan_expires_at
        timestamptz plan_used_at
        jsonb proposal
        varchar proposal_state
        timestamptz applied_at
        timestamptz created_at
    }
```
A conversation is private to its user. Deleting the screen or the user deletes its
conversations; deleting a conversation deletes its messages.

## Runtime accounts (migration 023)

```mermaid
erDiagram
    PROJECTS ||--o{ PROJECT_RUNTIME_ROLES : "defines (CASCADE)"
    PROJECTS ||--o{ PROJECT_RUNTIME_USERS : "has (CASCADE)"
    PROJECT_RUNTIME_ROLES ||--o{ PROJECT_RUNTIME_USERS : "assigned (RESTRICT)"
    PROJECT_RUNTIME_USERS ||--o{ PROJECT_RUNTIME_SESSIONS : "signs in (CASCADE)"
    PROJECT_RUNTIME_SESSIONS ||--o{ PROJECT_RUNTIME_REFRESH_TOKENS : "rotates (CASCADE)"
    PROJECT_RUNTIME_ROLES {
        uuid id PK
        uuid project_id FK
        varchar code
        varchar name
        boolean can_write
        int sort_order
    }
    PROJECT_RUNTIME_USERS {
        uuid id PK
        uuid project_id FK
        varchar username
        text password_hash
        uuid role_id FK
        varchar status
        timestamptz last_login_at
    }
    PROJECT_RUNTIME_SESSIONS {
        uuid id PK
        uuid user_id FK
        timestamptz expires_at
        timestamptz revoked_at
    }
    PROJECT_RUNTIME_REFRESH_TOKENS {
        uuid id PK
        uuid session_id FK
        varchar token_hash UK
        timestamptz used_at
        timestamptz revoked_at
    }
```

`projects.runtime_default_role_id` references `project_runtime_roles` (SET NULL).
(project_id, code) and (project_id, username) are unique.

## Database connections (migration 027)

```mermaid
erDiagram
    PROJECTS ||--o{ PROJECT_DATABASE_CONNECTIONS : "has (CASCADE)"

    PROJECT_DATABASE_CONNECTIONS {
        uuid id PK
        uuid project_id FK
        varchar name
        varchar name_key UK
        varchar type
        varchar host
        int port
        varchar database_name
        varchar username
        text encrypted_password
        smallint encryption_version
        boolean tls_enabled
        boolean tls_verify_certificate
        int connect_timeout_ms
        int config_version
        varchar last_test_status
        timestamptz last_tested_at
        int last_test_duration_ms
        varchar last_test_error_code
        timestamptz created_at
        timestamptz updated_at
    }
```

