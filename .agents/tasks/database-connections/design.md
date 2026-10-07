# Design — Database Connections (Giai đoạn 1)

Nguồn: `spec.md` (chuẩn) và `requirements.md` (FR/AC được tham chiếu bằng mã, ví dụ FR-G4, AC35). Tài liệu này chốt mọi quyết định kiến trúc; người triển khai không cần chọn thêm phương án. Đây là bản sửa lần 3 sau ba vòng `design-review.md` (đều CHANGES_REQUESTED); phản hồi round 1 ở mục 11, round 2 ở mục 11.1, round 3 ở mục 11.2. Hành vi driver ở mục 4.4–4.5 đã được đối chiếu với source của đúng phiên bản pin (`npm pack` vào `/tmp`, không cài vào repo).

## 0. Tổng quan

Mỗi project có danh sách cấu hình kết nối đến database bên ngoài (PostgreSQL, MySQL, SQL Server), lưu trong bảng mới `project_database_connections` của PostgreSQL nội bộ qua Prisma. Password được mã hóa AES-256-GCM bằng khóa từ biến môi trường `DATABASE_CONNECTIONS_ENCRYPTION_KEY`. Backend thêm module NestJS `database-connections` gồm controller (HTTP contract), service (CRUD, project scope, cập nhật kết quả test có điều kiện theo `configVersion`), credentials service (mã hóa/giải mã) và test service (giới hạn đồng thời, timer theo pha, phân loại lỗi, cleanup có giới hạn) gọi ba adapter mỏng bọc driver `pg`, `mysql2`, `tedious`. Mỗi lần test tạo một client riêng, chạy `SELECT 1`, đóng client; không có pool, không có kết nối thường trực. Frontend thêm feature `database-connections` (TanStack Query, RHF + Zod, shadcn/ui), trang `/projects/:projectId/database`, và mục "Database" trên rail project ngay dưới "Truyền thông". Rail được tách khỏi `DesignerProjectSidebar` thành component dùng chung để trang Database hiển thị cùng rail với trạng thái active đúng.

Stack đã khóa (không đổi khi triển khai):

| Lớp | Công nghệ |
|---|---|
| Backend | NestJS 11, Prisma 6, class-validator/class-transformer, `@nestjs/throttler` 6.7.1 (đã có), `node:crypto` |
| Driver | `pg` **8.23.1** + `@types/pg` **8.23.1** (dev), `mysql2` **3.24.5** (có types sẵn), `tedious` **20.3.3** (có types sẵn; yêu cầu Node ≥ 22, khớp `@types/node` ^24 hiện có) |
| Frontend | React 19, TanStack Query 5, React Hook Form 7 + Zod 4, shadcn/ui primitives trong `src/common/components/ui`, lucide-react, i18next |
| Test | Jest + ts-jest (BE), Vitest + Testing Library (FE) |

Cài bằng `pnpm add pg@8.23.1 mysql2@3.24.5 tedious@20.3.3` và `pnpm add -D @types/pg@8.23.1` trong `designer-server/` (pin chính xác, không `^`). Không package nào cần build script nên không sửa `pnpm-workspace.yaml` (`allowBuilds`). Frontend không thêm dependency.

### 0.1 Quyết định khác/so với requirements

- **`tedious` trực tiếp thay cho `mssql`** (FR-F4 ghi `mssql (tedious)`). `mssql` bọc tedious trong pool `tarn`; với một lần test, pool là tầng thừa và khiến việc hủy kết nối đang dựng dở (late completion, FR-G5) khó kiểm soát vì tài nguyên do `tarn` tạo. `tedious.Connection` cho phép tạo một kết nối, `connect(cb)`, `close()` (đóng socket ngay cả khi đang kết nối) và phát sự kiện `errorMessage` chứa số lỗi server (18456, 4060) để phân loại bằng mã. Spec cho phép "mssql/tedious"; FR-G2 (không dùng global pool) được thỏa tự nhiên.
- **Timer theo pha do test service sở hữu** là nguồn phân loại `CONNECT_TIMEOUT`/`TEST_TIMEOUT` (không dựa vào message). Timeout của driver chỉ là lớp dự phòng, đặt lớn hơn 1 000 ms (mục 4.4).
- **`hasPassword` luôn `true`** trong phase 1 vì `encrypted_password` NOT NULL (password bắt buộc khi tạo, D12). Field giữ nguyên trong contract cho các cơ chế đăng nhập sau này.
- **Lưu kết quả test làm thay đổi `updatedAt`** (Prisma `@updatedAt` áp dụng cho `updateMany`). Chấp nhận: FE không hiển thị `updatedAt`; giữ nguyên giá trị cũ sẽ ghi đè sai `updatedAt` của lần đổi tên đồng thời.
- **Mục rail dạng dialog** (Biến, Ngôn ngữ, Quyền truy cập) bấm từ trang Database: quay về designer và mở đúng dialog qua router state (mục 6.2). Requirements chỉ nói "mục dạng tab thì chọn sẵn tab"; nếu không xử lý, mục "Quyền truy cập" sẽ mở designer với panel trống. Quay về designer ưu tiên màn hình đang sửa trước khi mở Database (`returnScreenId`), không phải luôn màn hình khởi động.
- **Thiếu khóa mã hóa → mọi thao tác test (kể cả test nháp và override có password) trả 503.** Test nháp không đọc credentials đã lưu, nhưng khi thiếu khóa người dùng không thể lưu connection; cho test thành công rồi lưu thất bại là UX gây hiểu nhầm, và một mã lỗi duy nhất cho "tính năng chưa được cấu hình trên server" dễ hiểu hơn. FR-I3 cho phép lựa chọn này.
- **MySQL + host là địa chỉ IP + bật xác minh chứng chỉ: chỉ xác minh chuỗi chứng chỉ (CA), không xác minh IP trong SAN.** Đã kiểm tra `mysql2@3.24.5` (`lib/base/connection.js` `startTLS`): không có `verifyIdentity` thì `checkServerIdentity` trả `undefined` (không kiểm tên máy); có `verifyIdentity` mà host là IP thì `servername` bị bỏ và Node kiểm danh tính với `'localhost'` (đã thử bằng `tls.connect({ socket })` trên Node v25: `ERR_TLS_CERT_ALTNAME_INVALID`), nên mọi kết nối IP + xác minh sẽ luôn lỗi. Vì vậy adapter đặt `verifyIdentity: tlsVerifyCertificate && net.isIP(host) === 0`. Với hostname, MySQL được kiểm cả chuỗi lẫn tên máy như PostgreSQL/SQL Server. Ghi vào báo cáo bàn giao là giới hạn đã biết.

## 1. Cấu trúc file

### 1.1 Backend (`designer-server/`)

```text
src/modules/database-connections/
  database-connections.module.ts
  database-connections.controller.ts
  database-connections.controller.spec.ts        # metadata quyền + HttpCode
  database-connections.service.ts
  database-connections.service.spec.ts
  database-connections.controller.http.spec.ts   # supertest: không body → 200, userId, IsDivisibleBy
  database-connection-test.service.ts
  database-connection-test.service.spec.ts
  database-credentials.service.ts
  database-credentials.service.spec.ts
  database-connections.constants.ts              # type, port mặc định, giới hạn, mã lỗi, message an toàn
  database-connection-config.utils.ts            # resolveConfig, normalizeTls, savedBaseOf (thuần)
  database-connection-config.utils.spec.ts
  database-error-classifier.ts                   # duyệt chuỗi lỗi + mapping mã Node chung
  database-error-classifier.spec.ts
  test-concurrency-limiter.ts
  test-concurrency-limiter.spec.ts
  validation/
    database-host.ts                              # isValidDatabaseHost + decorator @IsDatabaseHost
    database-host.spec.ts
  dto/
    database-connection-list-query.dto.ts
    create-database-connection.dto.ts             # + DatabaseConnectionConfigDto (base)
    update-database-connection.dto.ts
    test-database-connection.dto.ts               # DraftTestDto, SavedTestDto, RequiredConnectionConfigDto, TestOverrideDto
    database-connection-response.dto.ts           # class chỉ dùng cho Swagger
    dto-validation.spec.ts
  adapters/
    database-adapter.interface.ts
    database-adapters.provider.ts                 # token DATABASE_ADAPTERS
    base-test-session.ts                          # aborted/ended/isClosed/whenClosed dùng chung
    adapter-lifecycle.spec.ts                     # adapter thật + blackhole net.Server, đếm socket
    test-utils/blackhole-server.ts                # helper chỉ dùng trong spec
    postgres.adapter.ts      postgres.adapter.spec.ts
    mysql.adapter.ts         mysql.adapter.spec.ts
    sql-server.adapter.ts    sql-server.adapter.spec.ts
prisma/schema.prisma                              # model mới + relation trong Project
prisma/migrations/20261011000000_add_project_database_connections/migration.sql
src/config/env.validation.ts                      # validate khóa
src/app.module.ts                                 # import DatabaseConnectionsModule
.env.example
package.json, pnpm-lock.yaml                      # 4 dependency mới
```

### 1.2 Database (`database/`)

```text
migrations/027_add_project_database_connections.sql
docs/database-schema.md     # thêm mục (file đang có thay đổi của người dùng: chỉ append)
docs/erd.md                 # thêm mục ERD
README.md                   # thêm dòng psql cho 027 sau dòng 026 (file đang có thay đổi: sửa đúng chỗ đó)
```

### 1.3 Frontend (`designer-web/`)

```text
src/constants/routes.ts                           # projectDatabase pattern + path
src/app/router.tsx                                # route lazy dưới designerAccess
src/pages/ProjectDatabasePage.tsx                 # default export
src/features/database-connections/
  database-connections.keys.ts
  index.ts                                        # chỉ export non-UI
  types/database-connection.types.ts, types/index.ts
  constants/database-connection.constants.ts, constants/index.ts
  schemas/database-connection.schema.ts (+ .test.ts), schemas/index.ts
  services/database-connection.service.ts, services/index.ts
  utils/database-connection.mapper.ts (+ .test.ts)
  utils/database-host.utils.ts (+ .test.ts)
  utils/database-connection.utils.ts (+ .test.ts)  # nextPortForType, connectionFingerprint, server pagination
  utils/database-connection-errors.ts (+ .test.ts) # code → i18n key
  hooks/useDatabaseConnections.ts                 # list query
  hooks/useDatabaseConnectionMutations.ts (+ .test.tsx)
  hooks/index.ts
  components/DatabaseConnectionsView.tsx
  components/DatabaseConnectionsTable.tsx
  components/DatabaseConnectionRow.tsx            # mỗi dòng sở hữu mutation test riêng
  components/DatabaseTestStatusBadge.tsx
  components/DatabaseConnectionFormDialog.tsx (+ .test.tsx)
  components/DatabasePasswordField.tsx
  components/DeleteDatabaseConnectionDialog.tsx
  components/DatabaseConnectionsView.test.tsx
src/features/designer/
  constants/project-nav.constants.ts              # PROJECT_NAV_ITEMS (chuyển TABS ra đây + database)
  components/sidebar/ProjectNavRail.tsx (+ .test.tsx)
  utils/project-nav.utils.ts (+ .test.ts)         # router-state intent mở dialog
  components/DesignerProjectSidebar.tsx           # dùng ProjectNavRail
src/features/projects/hooks/useOpenProjectDesigner.ts   # chuyển tiếp intent (useLocation, cả hai nhánh navigate)
src/features/projects/hooks/useOpenProjectDesigner.test.tsx
src/i18n/locales/{vi,en,zh}.ts                    # đang có thay đổi của người dùng: chỉ thêm key
src/features/database-connections/i18n-database-connections.test.ts   # không placeholder, en/zh đã dịch
```

File có thay đổi dở của người dùng (theo `baseline-git-status.txt`) bị chạm: `vi.ts`, `en.ts`, `zh.ts`, `database/README.md`, `database/docs/database-schema.md`. Chỉ thêm nội dung mới bằng chỉnh sửa có mục tiêu; không format lại, không revert, không stage.

## 2. Schema và migration

### 2.1 Prisma model

```prisma
/// External database connection of one project (phase 1: configuration + connection test only).
model ProjectDatabaseConnection {
  id                   String    @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  projectId            String    @map("project_id") @db.Uuid
  name                 String    @db.VarChar(150)
  /// NFKC + trim + lower-case of name; uniqueness key within the project.
  nameKey              String    @map("name_key") @db.VarChar(150)
  /// POSTGRESQL | MYSQL | SQL_SERVER
  type                 String    @db.VarChar(20)
  host                 String    @db.VarChar(253)
  port                 Int
  databaseName         String    @map("database_name") @db.VarChar(128)
  username             String    @db.VarChar(128)
  /// base64(iv[12] || authTag[16] || ciphertext), AES-256-GCM. Never returned by the API.
  encryptedPassword    String    @map("encrypted_password")
  encryptionVersion    Int       @default(1) @map("encryption_version") @db.SmallInt
  tlsEnabled           Boolean   @default(false) @map("tls_enabled")
  tlsVerifyCertificate Boolean   @default(true) @map("tls_verify_certificate")
  connectTimeoutMs     Int       @default(10000) @map("connect_timeout_ms")
  /// Incremented when a connection-affecting field changes; guards stale test results.
  configVersion        Int       @default(1) @map("config_version")
  /// SUCCESS | FAILED; null = not tested since the last connection-affecting change.
  lastTestStatus       String?   @map("last_test_status") @db.VarChar(20)
  lastTestedAt         DateTime? @map("last_tested_at") @db.Timestamptz(6)
  lastTestDurationMs   Int?      @map("last_test_duration_ms")
  lastTestErrorCode    String?   @map("last_test_error_code") @db.VarChar(50)
  project              Project   @relation(fields: [projectId], references: [id], onDelete: Cascade, onUpdate: NoAction)
  createdAt            DateTime  @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt            DateTime  @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  @@unique([projectId, nameKey], map: "uq_project_database_connections_project_name_key")
  @@index([projectId, name, id], map: "idx_project_database_connections_project_name")
  @@map("project_database_connections")
}
```

`Project` thêm `databaseConnections ProjectDatabaseConnection[]`. Kiểu `type`/`lastTestStatus` là string + CHECK (theo pattern `runtime_auth_mode`, `status` của `project_runtime_users`), không dùng Prisma enum.

`onDelete: Cascade` khớp `Tag`, `ProjectRuntimeUser`: xóa project xóa luôn credentials (AC38). Unique `(project_id, name_key)` vừa enforce tên trùng vừa phục vụ lookup theo project; index `(project_id, name, id)` khớp đúng `ORDER BY name, id` của list (NFR-4). Không thêm index riêng cho `project_id` (đã là prefix của cả hai index). Tìm kiếm `ILIKE` trên name/host/database_name không có index: số connection/project nhỏ, lọc sau khi đã giới hạn theo `project_id`.

### 2.2 Migration SQL

Cùng nội dung ở hai nơi:

- Prisma: `prisma/migrations/20261011000000_add_project_database_connections/migration.sql` (không BEGIN/COMMIT, Prisma tự bọc transaction).
- Độc lập: `database/migrations/027_add_project_database_connections.sql`, dòng đầu `-- Runtime-equivalent migration: designer-server/prisma/migrations/20261011000000_add_project_database_connections`, bọc `BEGIN; … COMMIT;`.

```sql
-- External database connections per project (phase 1: configuration and connection test).
-- Passwords are AES-256-GCM ciphertext (key: DATABASE_CONNECTIONS_ENCRYPTION_KEY); new table, no backfill.
CREATE TABLE IF NOT EXISTS "project_database_connections" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "name_key" VARCHAR(150) NOT NULL,
    "type" VARCHAR(20) NOT NULL,
    "host" VARCHAR(253) NOT NULL,
    "port" INTEGER NOT NULL,
    "database_name" VARCHAR(128) NOT NULL,
    "username" VARCHAR(128) NOT NULL,
    "encrypted_password" TEXT NOT NULL,
    "encryption_version" SMALLINT NOT NULL DEFAULT 1,
    "tls_enabled" BOOLEAN NOT NULL DEFAULT false,
    "tls_verify_certificate" BOOLEAN NOT NULL DEFAULT true,
    "connect_timeout_ms" INTEGER NOT NULL DEFAULT 10000,
    "config_version" INTEGER NOT NULL DEFAULT 1,
    "last_test_status" VARCHAR(20),
    "last_tested_at" TIMESTAMPTZ(6),
    "last_test_duration_ms" INTEGER,
    "last_test_error_code" VARCHAR(50),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "project_database_connections_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "project_database_connections_project_id_fkey" FOREIGN KEY ("project_id")
        REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT "project_database_connections_type_check"
        CHECK ("type" IN ('POSTGRESQL', 'MYSQL', 'SQL_SERVER')),
    CONSTRAINT "project_database_connections_port_check" CHECK ("port" BETWEEN 1 AND 65535),
    CONSTRAINT "project_database_connections_connect_timeout_check"
        CHECK ("connect_timeout_ms" BETWEEN 1000 AND 60000 AND "connect_timeout_ms" % 1000 = 0),
    CONSTRAINT "project_database_connections_last_test_status_check"
        CHECK ("last_test_status" IS NULL OR "last_test_status" IN ('SUCCESS', 'FAILED')),
    CONSTRAINT "project_database_connections_config_version_check" CHECK ("config_version" >= 1)
);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_project_database_connections_project_name_key"
    ON "project_database_connections"("project_id", "name_key");
CREATE INDEX IF NOT EXISTS "idx_project_database_connections_project_name"
    ON "project_database_connections"("project_id", "name", "id");
```

`IF NOT EXISTS` giúp bản SQL độc lập chạy lại an toàn như 026. Tên PK/FK/index đúng quy ước Prisma nên `prisma migrate diff` không báo drift; CHECK constraint Prisma không quản lý (giống migration 023). Không chạy migration trên database chưa xác định; người triển khai chỉ chạy `pnpm prisma:generate` và báo trạng thái chưa deploy.

### 2.3 Tài liệu

- `docs/database-schema.md`: thêm `### Database connections per project (migration 027)` sau mục migration 023 (bảng cột, ràng buộc, cascade, ghi chú mã hóa và `config_version`).
- `docs/erd.md`: thêm `## Database connections (migration 027)` với `erDiagram` `projects ||--o{ project_database_connections : "has"`.
- `README.md`: thêm `psql -d fine_designer -f database/migrations/027_add_project_database_connections.sql` ngay sau dòng 026.

## 3. Backend: HTTP contract

### 3.1 Endpoint

Controller `@ApiTags('Database connections') @ApiBearerAuth() @Controller('projects/:projectId/database-connections')`. Mọi `projectId`, `connectionId` qua `ParseUUIDPipe`. Route `test` (tĩnh) khai báo trước `:connectionId` để không bị bắt nhầm (thực tế khác method nên không xung đột, nhưng giữ thứ tự cho rõ).

| Method + path (dưới `/api`) | Decorator quyền | Status | Body trả về |
|---|---|---|---|
| `GET /projects/:projectId/database-connections?q&offset&limit` | `@ProjectAccess(VIEW, 'project')` | 200 | `{ items: Connection[], total, offset, limit }` |
| `GET …/:connectionId` | VIEW | 200 | `Connection` |
| `POST …` | ADMIN | 201 | `Connection` |
| `PATCH …/:connectionId` | ADMIN | 200 | `Connection` |
| `DELETE …/:connectionId` | ADMIN | 200 | `{ id }` |
| `POST …/test` | ADMIN + `@UseGuards(UserThrottlerGuard)` + `@Throttle({ default: { limit: 20, ttl: 60_000 } })` + `@HttpCode(200)` | 200 | `TestResult` |
| `POST …/:connectionId/test` | như trên | 200 | `TestResult` |

Hai handler test nhận `@CurrentUser() user: AuthUser` (decorator có sẵn ở `common/decorators/current-user.decorator.ts`, type ở `common/interfaces/auth-user.interface.ts`) và truyền `user.id` xuống service để log:

```ts
@Post('test') @HttpCode(200)
testDraft(@Param('projectId', ParseUUIDPipe) projectId: string,
          @Body() dto: DraftDatabaseConnectionTestDto, @CurrentUser() user: AuthUser) {
  return this.service.testDraft(projectId, dto, user.id)
}

@Post(':connectionId/test') @HttpCode(200)
testSaved(@Param('projectId', ParseUUIDPipe) projectId: string,
          @Param('connectionId', ParseUUIDPipe) connectionId: string,
          @Body() dto: SavedDatabaseConnectionTestDto | undefined, @CurrentUser() user: AuthUser) {
  // Express 5 để req.body = undefined khi không có body; ValidationPipe trả lại nguyên undefined.
  return this.service.testSaved(projectId, connectionId, dto ?? {}, user.id)
}
```

Đã xác minh (review): backend chạy Express 5.2.1 + NestJS 11.2.6; không body → `req.body === undefined` → `ValidationPipe` trả `undefined`. Vì vậy `?? {}` ở controller là bắt buộc; service luôn nhận object khác null. Để metatype validation không phụ thuộc cách TypeScript serialize union `X | undefined` vào `design:paramtypes`, dùng `@Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, expectedType: SavedDatabaseConnectionTestDto }))` cho đúng tham số này. Test e2e/controller bắt buộc (mục 9.1).

`ProjectAccessGuard` với resource `'project'` lấy project từ `:projectId` (route không có `:id`), nên không cần sửa guard. Guard bỏ qua kiểm tra với system role `ADMIN`; vì vậy service tự kiểm tra project tồn tại ở list/create/draft test (mục 4.1). Không có `@Public()`, không có endpoint runtime.

### 3.2 DTO và validation

Áp dụng `ValidationPipe({ whitelist, forbidNonWhitelisted, transform })` toàn cục: field lạ → 400. Không bật implicit conversion cho body: `"5432"` (string) → 400.

Helper `trim = ({ value }) => typeof value === 'string' ? value.trim() : value` (giữ giá trị không phải string để `@IsString` báo lỗi).

`DatabaseConnectionConfigDto` (base, chỉ dùng cho Create và Draft test; override dùng `RequiredConnectionConfigDto` bên dưới):

| Field | Bắt buộc | Rule | Lỗi |
|---|---|---|---|
| `type` | có | `@IsIn(['POSTGRESQL','MYSQL','SQL_SERVER'])` | 400 |
| `host` | có | `@Transform(trim) @IsString() @MinLength(1) @MaxLength(253) @IsDatabaseHost()` (mục 3.3) | 400 |
| `port` | có | `@IsInt() @Min(1) @Max(65535)` | 400 |
| `databaseName` | có | `@Transform(trim) @IsString() @MinLength(1) @MaxLength(128)` | 400 |
| `username` | có | `@Transform(trim) @IsString() @MinLength(1) @MaxLength(128)` | 400 |
| `tlsEnabled` | không, mặc định `false` | `@ValidateIf((_, v) => v !== undefined) @IsBoolean()` | 400 (gồm `null`) |
| `tlsVerifyCertificate` | không, mặc định `true` | `@ValidateIf((_, v) => v !== undefined) @IsBoolean()` | 400 (gồm `null`) |
| `connectTimeoutMs` | không, mặc định `10000` | `@ValidateIf((_, v) => v !== undefined) @IsInt() @Min(1000) @Max(60000) @IsDivisibleBy(1000)`; Swagger `description: 'Whole seconds expressed in milliseconds (1000–60000, multiple of 1000)'` | 400 (gồm `null`) |

Không dùng `@IsOptional()` cho ba field trên vì `@IsOptional` chấp nhận cả `null` (review round 2, finding 7). DTO **không** gán giá trị mặc định (không initializer trên property, không `@Transform` đặt default). Mặc định chỉ được áp ở một chỗ: helper thuần `resolveConfig` của service (file `database-connection-config.utils.ts` cùng module, export để unit test):

```ts
type ConfigBase = Pick<ResolvedDatabaseConfig, 'tlsEnabled' | 'tlsVerifyCertificate' | 'connectTimeoutMs'>
const SCHEMA_DEFAULTS: ConfigBase = {
  tlsEnabled: DEFAULT_TLS_ENABLED,                       // false
  tlsVerifyCertificate: DEFAULT_TLS_VERIFY_CERTIFICATE,  // true
  connectTimeoutMs: DEFAULT_CONNECT_TIMEOUT_MS,          // 10000
}
/** Bước 1: điền field thiếu từ `base`; bước 2: normalizeTls. Thứ tự này là cố định. */
function resolveConfig(dto: DatabaseConnectionConfigDto | RequiredConnectionConfigDto,
                       password: string, base: ConfigBase = SCHEMA_DEFAULTS): ResolvedDatabaseConfig {
  const filled = {
    type: dto.type, host: dto.host, port: dto.port, databaseName: dto.databaseName, username: dto.username,
    password,
    tlsEnabled: dto.tlsEnabled ?? base.tlsEnabled,
    tlsVerifyCertificate: dto.tlsVerifyCertificate ?? base.tlsVerifyCertificate,
    connectTimeoutMs: dto.connectTimeoutMs ?? base.connectTimeoutMs,
  }
  return normalizeTls(filled)   // tlsEnabled === false → tlsVerifyCertificate = true
}
```

Nơi dùng: `create` (`resolveConfig(dto, dto.password)`, sau đó bỏ `password` khỏi phần ghi DB và mã hóa riêng), `testDraft` (`resolveConfig(dto, dto.password)`), override (`resolveConfig(override, password, savedBaseOf(row))`, mục 4.1). Với override, `base` là cấu hình **đã lưu** chứ không phải `SCHEMA_DEFAULTS`; vì ba field là bắt buộc trong DTO nên nhánh `??` không bao giờ chạy, `base` chỉ là phòng thủ chiều sâu: nếu sau này có ai nới DTO, field thiếu vẫn lấy giá trị đã lưu, không bao giờ lấy mặc định `tlsEnabled: false`. PATCH không dùng `resolveConfig`: field omit giữ giá trị hiện tại (merge ở 4.1) rồi gọi `normalizeTls(next)`.

- `CreateDatabaseConnectionDto extends DatabaseConnectionConfigDto` + `name` (`@Transform(trim) @IsString() @MinLength(1) @MaxLength(150)`) + `password` (`@IsString() @MinLength(1) @MaxLength(512)`, không trim, Swagger `format: 'password', writeOnly: true`).
- `DraftDatabaseConnectionTestDto extends DatabaseConnectionConfigDto` + `password` như trên (không có `name`).
- `UpdateDatabaseConnectionDto`: class **độc lập**, khai báo lại từng field (`name`, `type`, `host`, `port`, `databaseName`, `username`, `password`, `tlsEnabled`, `tlsVerifyCertificate`, `connectTimeoutMs`); không `extends`, không `PartialType`/`OmitType` (để không thừa hưởng decorator `@IsOptional`/required nào). Mỗi field dùng `@ValidateIf((_, v) => v !== undefined)` + cùng rule như Create (cùng `@Transform(trim)` cho `name`/`host`/`databaseName`/`username`), nên `null` → 400 thay vì bị coi như omit hay lọt xuống Prisma thành 500. Swagger dùng `@ApiPropertyOptional`. `password: ""` → 400 (`MinLength(1)`); omit → giữ password.
- `RequiredConnectionConfigDto`: class **độc lập** (không `extends DatabaseConnectionConfigDto`, không `PartialType`/`RequiredType`, để không thừa hưởng `@ValidateIf`). `type`, `host`, `port`, `databaseName`, `username` khai báo lại với đúng rule của bảng trên. Ba field còn lại **bắt buộc**, không `@ValidateIf`, không `@IsOptional`: `tlsEnabled` `@IsBoolean()`, `tlsVerifyCertificate` `@IsBoolean()`, `connectTimeoutMs` `@IsInt() @Min(1000) @Max(60000) @IsDivisibleBy(1000)`. Thiếu field hoặc `null` → 400 (ValidationPipe toàn cục, message validation mặc định). Swagger dùng `@ApiProperty({ required: true })` cho cả tám field.
- `DatabaseConnectionTestOverrideDto extends RequiredConnectionConfigDto` + `password?` (`@ValidateIf((_, v) => v !== undefined) @IsString() @MinLength(1) @MaxLength(512)`, Swagger `@ApiPropertyOptional({ format: 'password', writeOnly: true, description: 'Omit to use the saved password' })`). Lý do (FR-E4, spec D.8): override có thể gửi password **đã lưu** tới server; nếu `tlsEnabled` được phép omit và rơi về mặc định `false`, password đã lưu sẽ bị gửi qua kết nối không mã hóa trong khi cấu hình đã lưu bật TLS. Contract BE bắt client nói rõ cả ba giá trị thay vì dựa vào việc FE luôn gửi đủ. Create/Draft giữ optional + mặc định vì password đến từ chính request đó.
- `SavedDatabaseConnectionTestDto`: `override?` (`@IsOptional() @ValidateNested() @Type(() => DatabaseConnectionTestOverrideDto)`). Body `{}` hoặc không có body (controller chuyển `undefined` thành `{}`, mục 3.1) → test cấu hình đã lưu. `override: null` → `@IsOptional` coi như không có → test cấu hình đã lưu (giống không gửi). Swagger `@ApiBody({ required: false, examples: { saved: { summary: 'Test the saved configuration and record the result', value: {} }, override: { summary: 'Test unsaved edits; result is not recorded', value: { override: { type: 'POSTGRESQL', host: '192.168.10.20', port: 5432, databaseName: 'plant_mes', username: 'fine_reader', tlsEnabled: true, tlsVerifyCertificate: true, connectTimeoutMs: 10000 } } } } })` (ví dụ override không có `password` → dùng password đã lưu; ba field TLS/timeout luôn có mặt) và `@ApiOperation({ description })` mô tả hai trường hợp, ghi rõ "All override connection fields are required except password".
- `DatabaseConnectionListQueryDto`: `q?` (`trimToUndefined`, `@IsString() @MaxLength(200)`), `offset` (`@Type(() => Number) @IsInt() @Min(0)`, mặc định 0), `limit` (`@Type(() => Number) @IsInt() @Min(1) @Max(100)`, mặc định 20) — theo `project-tag-list.dto.ts`.

Chuẩn hóa sau validation (service, `normalizeTls`): khi `tlsEnabled === false` thì lưu/dùng `tlsVerifyCertificate = true` (FR-D9). Create, draft test và override đi qua `resolveConfig` (mặc định trước, `normalizeTls` sau); PATCH gọi `normalizeTls` trên kết quả merge. Không nơi nào gọi `normalizeTls` trên DTO chưa điền mặc định.

### 3.3 Quy tắc host (giống hệt FE và BE)

`isValidDatabaseHost(raw)` trên chuỗi đã trim:

1. Độ dài 1–253; không chứa khoảng trắng, `/`, `\`, `?`, `#`, `@`, `%`, `[`, `]` → ngược lại sai (loại URL, path, `user@host`, named instance `host\INST`, zone ID IPv6, IPv6 có ngoặc).
2. Có `:` → phải là IPv6: chỉ gồm `[0-9A-Fa-f:.]` và hợp lệ (BE `net.isIPv6`, FE parse `new URL('http://[' + host + ']')` thành công). Nhờ đó `db:5432`, `http://db` bị loại.
3. Chỉ gồm chữ số và `.` → phải là IPv4 hợp lệ (BE `net.isIPv4`; FE regex 4 octet 0–255, không số 0 đứng đầu trừ chính `0`). `10.0.0.256` bị loại.
4. Còn lại là hostname: các nhãn cách nhau bởi `.`, mỗi nhãn 1–63 ký tự `[A-Za-z0-9_-]`, không bắt đầu/kết thúc bằng `-`. Cho phép `_` vì máy Windows trong xưởng hay có tên kiểu NetBIOS. Không cấm `localhost` hay dải nội bộ (D15).

Fixture dùng chung trong cả hai test: hợp lệ `db-01`, `10.0.0.5`, `192.168.1.10`, `localhost`, `fe80::1`, `::1`, `sql_srv01.plant.local`; không hợp lệ `http://db`, `db/x`, `db:5432`, `user@db`, `a b`, `host\SQLEXPRESS`, `[::1]`, `fe80::1%eth0`, `10.0.0.256`, `-db`, chuỗi rỗng, 254 ký tự. Decorator BE: `@IsDatabaseHost()` dựng bằng `registerDecorator`, message `host must be a hostname or an IP address without protocol, port or path`.

### 3.4 Response

`Connection` (Prisma `select` tường minh `PUBLIC_CONNECTION_SELECT`, không bao giờ select `encryptedPassword`, `nameKey`, `configVersion`, `encryptionVersion` cho response):

```ts
interface DatabaseConnectionResponse {
  id: string; projectId: string; name: string;
  type: 'POSTGRESQL' | 'MYSQL' | 'SQL_SERVER';
  host: string; port: number; databaseName: string; username: string;
  tlsEnabled: boolean; tlsVerifyCertificate: boolean; connectTimeoutMs: number;
  hasPassword: boolean;                       // true (cột NOT NULL)
  lastTestStatus: 'SUCCESS' | 'FAILED' | null;
  lastTestedAt: string | null;                // ISO
  lastTestDurationMs: number | null;
  lastTestErrorCode: DatabaseTestErrorCode | null;
  createdAt: string; updatedAt: string;
}
```

Hàm `toResponse(row)` dựng object bằng cách liệt kê từng field (không spread row) để field nội bộ thêm sau này không lọt ra.

`TestResult`:

```ts
interface DatabaseConnectionTestResponse {
  success: boolean;
  testedAt: string;           // ISO, thời điểm bắt đầu lần test
  durationMs: number;         // từ trước khi tạo client đến khi có kết quả; không tính cleanup
  errorCode?: DatabaseTestErrorCode;   // chỉ khi success = false
  message: string;            // câu tiếng Anh cố định theo code, không chứa host/user/driver text
}
type DatabaseTestErrorCode =
  | 'INVALID_CONFIG' | 'AUTH_FAILED' | 'CONNECTION_REFUSED' | 'HOST_NOT_FOUND'
  | 'CONNECT_TIMEOUT' | 'DATABASE_NOT_FOUND' | 'TLS_ERROR' | 'TEST_TIMEOUT' | 'CONNECTION_FAILED';
```

`TEST_RESULT_MESSAGES` trong constants, ví dụ `AUTH_FAILED: 'The database rejected the username or password'`, `success: 'Connection succeeded'`. FE hiển thị bản dịch theo code; `message` chỉ là fallback.

Swagger: `database-connection-response.dto.ts` khai báo class `DatabaseConnectionResponseDto`, `DatabaseConnectionListResponseDto`, `DatabaseConnectionTestResponseDto` với `@ApiProperty` để dùng trong `@ApiOkResponse`/`@ApiCreatedResponse`; service trả plain object cùng shape.

### 3.5 Lỗi HTTP

Body lỗi đi qua `HttpExceptionFilter` hiện có: `{ statusCode, message: { message, code }, path, timestamp }`; FE đọc bằng `extractErrorCode`.

| Tình huống | Status | `code` | Ghi chú |
|---|---|---|---|
| DTO sai, field lạ, UUID sai | 400 | — | message của class-validator |
| `nameKey` dài hơn 150 sau NFKC/lower-case | 400 | — | `BadRequestException('name is too long after normalization')`; chỉ xảy ra với ký tự đặc biệt mở rộng |
| Chưa đăng nhập | 401 | — | `JwtAuthGuard` |
| Không phải thành viên / quyền thấp | 403 | — | `ProjectAccessGuard` |
| Project không tồn tại (system ADMIN) | 404 | `PROJECT_NOT_FOUND` | list, create, draft test |
| Connection không có trong project | 404 | `DATABASE_CONNECTION_NOT_FOUND` | gồm connection của project khác |
| Trùng tên trong project | 409 | `DATABASE_CONNECTION_NAME_TAKEN` | Prisma P2002 |
| Không giải mã được password đã lưu | 409 | `DATABASE_CREDENTIALS_UNREADABLE` | sửa bằng cách nhập lại password và lưu |
| Vượt rate limit | 429 | — | `ThrottlerException` |
| Vượt giới hạn đồng thời | 429 | `DATABASE_TEST_BUSY` | `new HttpException({ message, code }, 429)` |
| Thiếu khóa mã hóa | 503 | `DATABASE_CREDENTIALS_KEY_MISSING` | `ServiceUnavailableException` |
| Lỗi không lường trước (DB nội bộ down…) | 500 | — | filter log `error`; mọi lỗi driver đã bị bắt trong test service nên không tới đây |

Kết nối thất bại khi cấu hình hợp lệ (sai password, từ chối, timeout, TLS…) luôn là **200** với `success: false` (spec E).

## 4. Backend: service

### 4.1 `DatabaseConnectionsService`

Phụ thuộc: `PrismaService`, `DatabaseCredentialsService`, `DatabaseConnectionTestService`.

Bất biến (service sở hữu, vì guard chỉ biết project, không biết connection): mọi truy vấn connection có `projectId` trong `where`. Không có hàm nào nhận `connectionId` mà không có `projectId`.

- `list(projectId, query)`: `assertProject(projectId)` (`project.findUnique({ select: { id } })`, null → 404 `PROJECT_NOT_FOUND`). `where = { projectId, OR?: [name|host|databaseName contains q, mode insensitive] }`. `$transaction([findMany({ where, select: PUBLIC_CONNECTION_SELECT, orderBy: [{ name: 'asc' }, { id: 'asc' }], skip: offset, take: limit }), count({ where })])` → `{ items: items.map(toResponse), total, offset, limit }`.
- `findOne(projectId, connectionId)`: `findFirst({ where: { id, projectId }, select })`; null → 404 `DATABASE_CONNECTION_NOT_FOUND`.
- `create(projectId, dto)`: `assertProject`; `credentials.assertAvailable()`; `id = randomUUID()`; `nameKey = nameKeyOf(dto.name)` (`name.normalize('NFKC').trim().toLowerCase()`, quá 150 → 400); `encryptedPassword = credentials.encrypt(dto.password, { projectId, connectionId: id })`; `config = resolveConfig(dto, dto.password)` (mặc định rồi `normalizeTls`, mục 3.2; field cấu hình ghi DB lấy từ `config`, trừ `password`); `create({ data: { id, projectId, …, encryptionVersion: 1 }, select })`. P2002 → 409 `DATABASE_CONNECTION_NAME_TAKEN`. Không test sau khi lưu (FR-G9).
- `update(projectId, connectionId, dto)`:
  1. Đọc `findFirst({ where: { id, projectId } })` các field cấu hình; null → 404.
  2. Merge `next = { ...current, ...definedFields(dto) }`, rồi `normalizeTls(next)`.
  3. `connectionChanged` = có field trong `CONNECTION_FIELDS = [type, host, port, databaseName, username, tlsEnabled, tlsVerifyCertificate, connectTimeoutMs]` khác giá trị hiện tại, **hoặc** `dto.password !== undefined` (password mới luôn tính là thay đổi; không giải mã để so sánh).
  4. Nếu có `dto.password`: `credentials.assertAvailable()` rồi `encrypt` với `{ projectId, connectionId }`.
  5. `data` gồm field đã đổi; nếu `name` đổi thì thêm `nameKey`; nếu `connectionChanged` thì thêm `configVersion: { increment: 1 }, lastTestStatus: null, lastTestedAt: null, lastTestDurationMs: null, lastTestErrorCode: null`.
  6. `prisma.projectDatabaseConnection.update({ where: { id: connectionId, projectId }, data, select })` (Prisma 6 cho phép field không unique trong `where` của `update`). P2025 (bị xóa giữa chừng) → 404; P2002 → 409.

  Tăng `configVersion` bằng `increment` nguyên tử nên một test cũ không bao giờ khớp phiên bản mới, kể cả khi hai lần sửa chạy đồng thời. Hai lần sửa đồng thời theo last-write-wins như các tài nguyên khác của ứng dụng.
- `remove(projectId, connectionId)`: `deleteMany({ where: { id, projectId } })`; `count === 0` → 404; trả `{ id: connectionId }`.
- `testDraft(projectId, dto, userId)`: `assertProject`; `credentials.assertAvailable()` (lý do ở 0.1); `tester.run({ projectId, userId, mode: 'draft', config: resolveConfig(dto, dto.password) })`. Không ghi DB.
- `testSaved(projectId, connectionId, dto: SavedDatabaseConnectionTestDto /* luôn khác null */, userId)`: mọi `tester.run` nhận thêm `userId`.
  1. `credentials.assertAvailable()`.
  2. `findFirst({ where: { id, projectId } })` gồm cấu hình, `encryptedPassword`, `encryptionVersion`, `configVersion`; null → 404.
  3. Có `dto.override` (DTO đã bảo đảm đủ tám field kết nối, mục 3.2): `password = override.password ?? credentials.decrypt(row, ids)`; `config = resolveConfig(override, password, savedBaseOf(row))` (`savedBaseOf(row) = { tlsEnabled: row.tlsEnabled, tlsVerifyCertificate: row.tlsVerifyCertificate, connectTimeoutMs: row.connectTimeoutMs }`; override được trộn lên cấu hình **đã lưu**, không bao giờ lên `SCHEMA_DEFAULTS`); `tester.run({ mode: 'override', connectionId, … })`; **không** ghi DB. Hệ quả: password đã lưu không bao giờ được gửi với TLS yếu hơn giá trị mà caller ghi rõ trong override.
  4. Không override: `password = credentials.decrypt(...)`; `config` từ row; `result = await tester.run({ mode: 'saved', … })`; sau đó `updateMany({ where: { id, projectId, configVersion: row.configVersion }, data: { lastTestStatus, lastTestedAt, lastTestDurationMs, lastTestErrorCode: errorCode ?? null } })`. `count === 0` (đã sửa/xóa trong lúc test) → bỏ qua, log `debug`, vẫn trả `result`. Lỗi Prisma khi ghi kết quả → để filter trả 500 (DB nội bộ hỏng là lỗi thật, không che giấu).

Biến password (plaintext) chỉ sống trong phạm vi hàm, truyền vào `ResolvedDatabaseConfig` và không gán vào field của class hay log. JavaScript không xóa được chuỗi khỏi bộ nhớ; đây là giới hạn chấp nhận được.

Rủi ro đã biết, chấp nhận theo spec: override không gửi password sẽ gửi password đã lưu tới host/type trong override. Một ADMIN của project có thể trỏ override tới server do mình kiểm soát để lấy password (ví dụ SQL Server không TLS chỉ làm rối login packet). Giảm thiểu: chỉ ADMIN, rate limit, log `log` mỗi lần test override gồm `projectId`, `connectionId`, `userId`, `type` (không có host). PATCH đổi host rồi test đã lưu cũng có cùng khả năng nên không thể loại bỏ hoàn toàn mà không vi phạm spec.

### 4.2 `DatabaseCredentialsService`

- Constructor đọc `config.get<string>('DATABASE_CONNECTIONS_ENCRYPTION_KEY')` (đã được `env.validation` kiểm tra); có thì `Buffer.from(value, 'base64')` (32 byte), không có thì `key = null`. `onModuleInit`: nếu `key === null` log `warn` một lần `DATABASE_CONNECTIONS_ENCRYPTION_KEY is not set; database connections cannot be created or tested`.
- `assertAvailable()`: `key === null` → `ServiceUnavailableException({ message: 'Database connection credentials are not configured on the server', code: 'DATABASE_CREDENTIALS_KEY_MISSING' })`.
- `encrypt(plain, { projectId, connectionId })`: `iv = randomBytes(12)`; `createCipheriv('aes-256-gcm', key, iv, { authTagLength: 16 })`; `setAAD(Buffer.from('fine:project-database-connection:v1:' + projectId + ':' + connectionId, 'utf8'))`; output `base64(iv || tag || ciphertext)`.
- `decrypt(row, ids)`: `assertAvailable()`; `encryptionVersion !== 1` hoặc buffer ngắn hơn 29 byte → unreadable; `setAuthTag`, `final()` ném lỗi (sai khóa, ciphertext bị chép sang dòng/project khác vì AAD lệch, dữ liệu hỏng) → log `warn` `{ projectId, connectionId, reason: 'decrypt-failed' }` (không log ciphertext hay lỗi crypto) và ném `ConflictException({ message: 'The saved password cannot be read; enter it again', code: 'DATABASE_CREDENTIALS_UNREADABLE' })`.

Không có khóa mặc định hay fallback. Không hỗ trợ xoay vòng khóa (out of scope); `encryption_version` để dành cho định dạng sau.

### 4.3 Biến môi trường

`env.validation.ts`, thêm trước `return`:

```ts
const dbCredentialsKey = String(config.DATABASE_CONNECTIONS_ENCRYPTION_KEY ?? '').trim();
if (dbCredentialsKey && (!/^[A-Za-z0-9+/]{43}=$/.test(dbCredentialsKey) ||
    Buffer.from(dbCredentialsKey, 'base64').length !== 32))
  throw new Error('DATABASE_CONNECTIONS_ENCRYPTION_KEY must be the base64 encoding of exactly 32 bytes (openssl rand -base64 32)');
```

và trả `DATABASE_CONNECTIONS_ENCRYPTION_KEY: dbCredentialsKey || undefined`. Message lỗi không in giá trị khóa. Thiếu khóa không chặn khởi động (D11); khóa có mà sai → app không khởi động (AC37).

`.env.example` (thêm cuối file):

```dotenv
# Encrypts the passwords of project database connections (AES-256-GCM).
# Base64 of exactly 32 random bytes; generate with: openssl rand -base64 32
# Keep it stable and backed up: changing or losing it makes saved passwords unreadable
# (they must be entered again). Empty: database connections cannot be created or tested.
DATABASE_CONNECTIONS_ENCRYPTION_KEY=""
```

### 4.4 `DatabaseConnectionTestService`

Hằng số (`database-connections.constants.ts`): `QUERY_TIMEOUT_MS = 5000`, `CLEANUP_TIMEOUT_MS = 5000`, `DRIVER_TIMEOUT_GRACE_MS = 1000`, `MAX_CONCURRENT_TESTS = 8`, `MAX_CONCURRENT_TESTS_PER_PROJECT = 2`, `TEST_QUERY = 'SELECT 1'`.

```ts
interface ResolvedDatabaseConfig {
  type: DatabaseType; host: string; port: number; databaseName: string;
  username: string; password: string;
  tlsEnabled: boolean; tlsVerifyCertificate: boolean; connectTimeoutMs: number;
}
run(input: { projectId: string; connectionId?: string; userId?: string;
             mode: 'draft' | 'saved' | 'override'; config: ResolvedDatabaseConfig }): Promise<TestResult>
```

Luồng `run`:

1. `release = limiter.tryAcquire(projectId)`; null → ném 429 `DATABASE_TEST_BUSY` (không xếp hàng).
2. `testedAt = new Date()`, `start = performance.now()`.
3. `session = adapter.createSession(config)` trong `try` (`let session: DatabaseTestSession | undefined`); ném đồng bộ → `INVALID_CONFIG` (driver từ chối cấu hình trước khi có I/O). Khi đó `session` là `undefined`: `finally` gọi `release()` ngay và bỏ qua `closeBounded`/`releaseWhenClosed` (không có tài nguyên nào để đóng).
4. Pha connect: `await withDeadline(session.connect(), config.connectTimeoutMs, 'CONNECT_TIMEOUT', session)`.
5. Pha query: `await withDeadline(session.ping(), QUERY_TIMEOUT_MS, 'TEST_TIMEOUT', session)` → thành công. Tổng thời gian test tối đa `connectTimeoutMs + 5000` (FR-G4).
6. `catch`: `PhaseTimeoutError` → code của pha; còn lại → `classifyTestError(error, adapter, { phase, tlsEnabled })`. `durationMs = round(performance.now() - start)`. `finally`: nếu `session === undefined` → `release()` rồi kết thúc; ngược lại `await closeBounded(session)`; sau đó **không** `release()` ngay mà `void releaseWhenClosed(session, release)` (xem dưới); response được trả mà không chờ bước này.

`withDeadline(promise, ms, code, session)`:

- `setTimeout` khi hết hạn: gọi `session.destroy()` (đóng socket thật, không chỉ thôi chờ), reject `PhaseTimeoutError(code)`. Timer được `clearTimeout` khi promise kết thúc trước.
- Luôn gắn `promise.catch(() => {})` để rejection muộn của driver không thành unhandled rejection.
- Không còn nhánh "gọi `destroy()` lần nữa khi promise resolve muộn": xử lý kết nối hoàn tất muộn là trách nhiệm của adapter (contract bên dưới), vì chỉ adapter biết socket nào còn sống. Test service không suy đoán.

`closeBounded(session)`:

- Nếu `session.isClosed()` (đã bị `destroy()` do timeout, hoặc driver đã báo `end`/`close`) → trả ngay, không gọi `close()`, không log.
- Ngược lại `await Promise.race([session.close(), sleep(CLEANUP_TIMEOUT_MS)])` (`close()` không bao giờ reject theo contract). Nhánh sleep thắng → log `warn` `{ projectId, type, reason: 'cleanup-timeout' }`.
- **Luôn** gọi `session.destroy()` sau cùng (an toàn khi lặp; mỗi lần đều hủy mọi tài nguyên còn sống).

Nhờ `isClosed()`, đường timeout (đã `destroy()`) không tốn thêm `CLEANUP_TIMEOUT_MS` và không sinh warn sai (finding 2). Thời gian request tối đa ≈ `connectTimeoutMs + 5 s` (query) `+ 5 s` (chỉ khi `close()` nhẹ nhàng sau một lần test thành công/thất bại-không-timeout bị treo) ≤ 70 s (NFR-2). Không retry ở bất kỳ tầng nào.

`releaseWhenClosed(session, release)`: `await Promise.race([session.whenClosed(), sleep(CLEANUP_TIMEOUT_MS)])` rồi `release()`. Slot vì vậy được giữ cho đến khi adapter xác nhận mọi socket đã đóng (gồm socket hoàn tất muộn mà adapter hủy sau timeout), nhưng không bao giờ quá `CLEANUP_TIMEOUT_MS` sau khi response đã trả. Nhánh sleep thắng → log `warn` `{ projectId, type, reason: 'release-before-closed' }`. Contract mà `releaseWhenClosed` dựa vào (mọi adapter, mục 4.5): `whenClosed()` có thể được gọi muộn, sau khi socket đã phát `'close'` và driver đã phát `'end'`; khi đó nó phải resolve ngay. Trạng thái đóng được ghi bởi listener gắn trước mọi sự kiện khả dĩ và được kiểm đồng bộ trong `whenClosed()`, nên warn này chỉ xuất hiện khi socket thực sự còn mở sau `CLEANUP_TIMEOUT_MS`. Diễn đạt chính xác của bất biến: "số slot đang giữ ≥ số test chưa xác nhận đóng socket, trừ các session vượt quá giới hạn cleanup (có log warn)". Không khẳng định slot phản ánh chính xác số socket còn sống (finding 7).

Logging: thất bại → `logger.warn('Database connection test failed', { projectId, connectionId, mode, type, errorCode, durationMs })`; thành công → `debug`; lỗi phân loại thành `CONNECTION_FAILED` → thêm `debug` với `error.constructor.name` và các `code` thu được trong chuỗi lỗi (không có message). Không bao giờ log `config`, DTO, password, driver options hay `error.message` của driver (message của driver có thể chứa username/host).

`TestConcurrencyLimiter` (class thuần, provider của module): `active` tổng và `Map<projectId, number>`; `tryAcquire(projectId)` trả hàm `release` chạy đúng một lần (gọi lặp không trừ hai lần) hoặc `null`; `activeCount(projectId?: string): number` trả số slot đang giữ toàn cục, hoặc của riêng project khi truyền `projectId` (0 nếu project chưa có trong map; entry về 0 thì bị xóa khỏi map). `activeCount` dùng cho test và log, không dùng trong luồng quyết định. Giới hạn trong một process (nhiều instance là out of scope).

### 4.5 Adapter

```ts
interface DatabaseTestSession {
  /** Resolve khi đã xác thực và chọn database. Gọi tối đa một lần. */
  connect(): Promise<void>;
  /** Chạy TEST_QUERY; timeout query của driver = QUERY_TIMEOUT_MS. */
  ping(): Promise<void>;
  /**
   * Đóng nhẹ nhàng. Resolve ngay nếu session đã aborted hoặc đã ended.
   * Không bao giờ reject. Chỉ gửi lệnh quit khi đã kết nối xong; chưa kết nối xong → destroy().
   */
  close(): Promise<void>;
  /**
   * Đặt aborted = true và hủy NGAY mọi socket/connection còn sống (socket.destroy(), không end()).
   * An toàn khi gọi lặp: MỖI lần gọi đều kiểm tra lại và hủy bất cứ thứ gì còn sống
   * (không phải "chỉ lần đầu"). Sau lần gọi đầu, adapter tự hủy mọi socket/connection
   * trở nên sống về sau (late completion) từ bên trong adapter. Không bao giờ ném lỗi.
   */
  destroy(): void;
  /** true khi aborted hoặc driver đã báo end/close của socket. */
  isClosed(): boolean;
  /** Resolve (không reject) khi mọi socket nền của session đã phát 'close'. */
  whenClosed(): Promise<void>;
}
interface DatabaseAdapter {
  readonly type: DatabaseType;
  createSession(config: ResolvedDatabaseConfig): DatabaseTestSession;
  /** Mã lỗi riêng của driver/server → mã test; undefined nếu không nhận ra. */
  classifyDriverError(error: ErrorLike, context: { phase: 'connect' | 'query'; tlsEnabled: boolean }): DatabaseTestErrorCode | undefined;
}
```

`DATABASE_ADAPTERS` (injection token) = `Map<DatabaseType, DatabaseAdapter>` dựng trong `database-adapters.provider.ts`; test service nhận map qua `@Inject` nên unit test thay bằng adapter giả. Mỗi session gắn listener `'error'` lên client ngay khi tạo (lỗi bất đồng bộ sau khi kết nối không làm crash process) và lưu lỗi đó để `connect`/`ping` reject.

Trạng thái chung của mọi session (hiện thực trong một base class nhỏ `BaseTestSession` ở `database-adapter.interface.ts` hoặc file `base-test-session.ts` cùng thư mục): `aborted: boolean`, `ended: boolean` (đặt bởi `destroy()` và bởi sự kiện `end`/`close` của driver/socket), `closedPromise` + `markClosed()` cho `whenClosed()`. `isClosed() = aborted || ended`. `close()` mở đầu bằng `if (this.isClosed()) return Promise.resolve()`.

Hành vi driver dưới đây đã được đối chiếu với source của đúng phiên bản pin (đường dẫn file trong ngoặc). Nếu phiên bản cài khác, người triển khai đối chiếu lại các điểm được đánh dấu "đã kiểm" trước khi chốt.

**PostgreSQL (`pg.Client`)**

```ts
new Client({
  host, port, database: databaseName, user: username, password,
  ssl: tlsEnabled ? { rejectUnauthorized: tlsVerifyCertificate } : false,
  connectionTimeoutMillis: connectTimeoutMs + DRIVER_TIMEOUT_GRACE_MS,   // dự phòng
  query_timeout: QUERY_TIMEOUT_MS, statement_timeout: QUERY_TIMEOUT_MS,
  application_name: 'FINE Designer connection test', keepAlive: false,
})
```

`ssl` luôn truyền tường minh nên `PGSSLMODE` trong môi trường không đổi được hành vi; mọi field kết nối đều truyền nên `PG*` env và `.pgpass` không được dùng. `pg` tự đặt SNI `servername` khi host không phải IP. TLS bật mà server trả "không hỗ trợ SSL" → `pg` báo lỗi, không fallback plaintext. Vòng đời (đã kiểm `pg/lib/connection.js`, `pg/lib/client.js` 8.23.1):

- Socket `net.Socket` được tạo trong constructor `Connection` (`this.stream = getStream(ssl)`), `stream.connect(port, host)` chỉ chạy trong `client.connect()`. Khi TLS, `upgradeToSSL` **thay** `connection.stream` bằng `TLSSocket` bọc socket gốc. Vì vậy session giữ `rawSocket = client.connection.stream` ngay sau `new Client(...)` và đọc lại `client.connection.stream` tại mỗi lần `destroy()`.
- `createSession`: tạo client, lấy `rawSocket`, `rawSocket.once('close', markClosed)`, `client.on('error', store)`, `client.connection.once('end', () => ended = true)`.
- `connect()` = `client.connect()`; `client.once('connect', …)` không cần: `pg` không có giai đoạn tạo socket mới sau constructor, nên hủy `rawSocket` khi đang connect hủy luôn TCP connect đang chờ (Node `socket.destroy()` trên socket `connecting`). Tuy vậy để chặn mọi trường hợp TLS hoàn tất muộn, `connect()` thêm `.then(() => { if (aborted) destroy() })` bên trong adapter (late completion được xử lý ở adapter, không ở test service).
- `ping()` = `client.query(TEST_QUERY)`.
- `close()` = `isClosed()` → resolve; ngược lại `client.end()` (pg resolve ngay nếu `_ended`; khi query đang treo `end()` tự `stream.destroy()`), bọc `.catch(() => {})`.
- `destroy()` = `aborted = true; ended = true;` rồi `for (s of new Set([client.connection.stream, rawSocket])) s?.destroyed || s?.destroy()`. Truy cập qua type hẹp `{ connection?: { stream?: Duplex } }` với `unknown` narrowing, không dùng `any`. Không gọi `client.end()` trong `destroy()`.
- `whenClosed()` = promise resolve khi `rawSocket` phát `'close'` (hủy `TLSSocket` cũng đóng socket gốc; hủy cả hai nên luôn có `'close'`).

**MySQL (`mysql2`, API callback, không dùng `mysql2/promise`)** — API callback trả object connection ngay khi tạo nên có thể `destroy()` trước khi handshake xong; `mysql2/promise.createConnection` chỉ trả object sau khi kết nối, dễ rò kết nối muộn.

```ts
createConnection({
  host, port, user: username, password, database: databaseName,
  ssl: tlsEnabled
    ? { rejectUnauthorized: tlsVerifyCertificate,
        verifyIdentity: tlsVerifyCertificate && net.isIP(host) === 0 }   // xem 0.1
    : undefined,
  connectTimeout: connectTimeoutMs + DRIVER_TIMEOUT_GRACE_MS,
  enableKeepAlive: false, multipleStatements: false,
  flags: ['-LOCAL_FILES'],          // server lạ không thể yêu cầu đọc file cục bộ
})
```

Vòng đời (đã kiểm `mysql2/lib/base/connection.js`, `lib/commands/quit.js` 3.24.5):

- `createConnection` gọi `Net.connect(port, host)` ngay trong constructor (`this.stream`); `startTLS` **thay** `conn.stream` bằng `TLSSocket` bọc socket gốc. Session giữ `rawSocket = conn.stream` ngay sau `createConnection`, `rawSocket.once('close', markClosed)`, `conn.on('error', store)`, `conn.on('end', () => ended = true)`.
- **Quan trọng: `conn.destroy()` của mysql2 3.24.5 chỉ là alias của `close()` = `this.stream.end()` (half-close, gửi FIN), KHÔNG hủy socket.** Với server nhận TCP nhưng không bao giờ trả lời/đóng, socket vẫn sống. Vì vậy adapter không dùng `conn.destroy()` để giải phóng tài nguyên.
- `connect()` bọc `conn.connect(cb)`; adapter thêm `conn.once('connect', () => { if (aborted) destroy() })` cho late completion.
- `ping()` = `conn.query({ sql: TEST_QUERY, timeout: QUERY_TIMEOUT_MS }, cb)`.
- `close()` = `isClosed()` → resolve. Chưa nhận handshake (`connected === false`, cờ riêng đặt trong callback `connect`) → `destroy()` rồi resolve (lệnh Quit sẽ xếp sau handshake đang chờ và treo). Đã kết nối → `new Promise(r => conn.end(() => r()))` (Quit gọi callback ngay khi bắt đầu; nếu connection đã ở closed-state, `_addCommandClosedState` gọi callback với lỗi ngay — cả hai đều resolve).
- `destroy()` = `aborted = true; ended = true;` gọi `conn.close()` (dọn `connectTimeout` timer và đặt `_closing` để mysql2 không phát `PROTOCOL_CONNECTION_LOST`), rồi `for (s of new Set([conn.stream, rawSocket])) s.destroyed || s.destroy()`.
- `whenClosed()` = resolve khi `rawSocket` phát `'close'`.

TLS bật mà server không hỗ trợ → `HANDSHAKE_NO_SSL_SUPPORT` (đã kiểm `commands/client_handshake.js`), không fallback.

**SQL Server (`tedious.Connection`)**

```ts
new Connection({
  server: host,
  authentication: { type: 'default', options: { userName: username, password } },
  options: {
    port, database: databaseName,
    encrypt: tlsEnabled,                                        // tedious mặc định true: luôn đặt tường minh
    trustServerCertificate: tlsEnabled ? !tlsVerifyCertificate : false,
    connectTimeout: connectTimeoutMs + DRIVER_TIMEOUT_GRACE_MS,
    requestTimeout: QUERY_TIMEOUT_MS, cancelTimeout: 1000,
    maxRetriesOnTransientErrors: 0, appName: 'FINE Designer connection test',
  },
})
```

Không đặt `instanceName` (named instance out of scope; luôn dùng port). Vòng đời (đã kiểm `tedious/lib/connection.js`, `lib/connector.js`, `lib/token/handler.js` 20.3.3):

- tedious không tạo socket trong constructor. `connect()` tạo `closeController` (`AbortController`) và chạy `initialiseConnection` với `AbortSignal.any([timeout, closeController.signal])`.
- `connection.close()` gọi `closeController.abort(ECLOSE)`, chuyển FINAL, `cleanupConnection()` (destroy `this.socket` nếu đã có; phát `'end'` đúng **một lần** qua `nextTick`, cờ `closed` chặn lần sau).
- Late completion đã được driver xử lý, kiểm từng giai đoạn: (a) DNS (`lookupAllAddresses`) reject ngay khi abort, kết quả lookup về sau bị bỏ, không tạo socket; (b) TCP đang connect (`connectInSequence`/`connectInParallel`) → `onAbort` gọi `socket.destroy()` cho mọi socket đang chờ; (c) socket vừa connect xong sau abort → `signal.throwIfAborted()` trong `initialiseConnection` ném → khối `catch` gọi `socket.destroy()`; (d) prelogin/TLS/login7 dùng `withAbortRace` + `catch` → `socket.destroy()`. Vì vậy với tedious, `destroy()` = `connection.close()` là đủ; không còn là giới hạn chưa xác minh.
- `createSession`: `connection.on('error', store)`, `connection.on('errorMessage', (token: { number: number }) => this.serverErrorNumbers.push(token.number))` (session giữ `private readonly serverErrorNumbers: number[] = []`; thu **mọi** số, không chỉ số cuối, vì SQL Server gửi 4060 rồi 18456 cho database không mở được và tedious ghi đè `loginError` bằng token cuối; lỗi `ELOGIN` của tedious không mang `number`), `connection.once('end', () => { this.ended = true; this.endEmitted = true; this.trackSocket(); this.maybeMarkClosed() })` (gắn trong `createSession`, tức trước khi `connect()` được gọi, nên `'end'` không thể phát trước listener), `connection.on('connect', (err) => { this.trackSocket(); if (!err && aborted) connection.close() })` (phòng thủ thêm).
- Trạng thái đóng **dính** (sticky), ghi bởi listener có trước sự kiện và kiểm đồng bộ. tedious gán `this.socket` trong `initialiseConnection` (L1128) và không bao giờ xóa; `cleanupConnection()` hủy socket rồi phát `'end'` qua `nextTick`. Vì vậy trên đường lỗi (timeout prelogin/login, `ELOGIN`, `EENCRYPT`, server reset), socket có thể đã phát `'close'` và `'end'` có thể đã phát **trước** khi `releaseWhenClosed` gọi `whenClosed()`. Không bao giờ gắn listener cho một sự kiện có thể đã phát mà không kiểm trạng thái trước:

  ```ts
  // sql-server.adapter.ts — field của session
  private endEmitted = false
  private socketClosed = false
  private trackedSocket: net.Socket | undefined

  /** Gọi ở mọi điểm connection.socket có thể vừa được gán: callback connect, listener 'end',
   *  đầu destroy()/close(), và whenClosed(). Idempotent. */
  private trackSocket(): void {
    const s = this.connection.socket
    if (!s || this.trackedSocket === s) return
    this.trackedSocket = s
    this.socketClosed = false
    if (s.closed) this.socketClosed = true          // Readable/Writable `closed` (Node ≥ 18): 'close' đã phát
    else s.once('close', () => { this.socketClosed = true; this.maybeMarkClosed() })
  }

  /** Đóng = 'end' đã phát VÀ (chưa từng có socket HOẶC socket đang theo dõi đã đóng). */
  private maybeMarkClosed(): void {
    if (this.endEmitted && (!this.connection.socket || this.socketClosed)) this.markClosed()
  }
  ```

  `markClosed()` của `BaseTestSession` idempotent (resolve `closedPromise` một lần). Re-routing (Azure SQL gateway thay socket) out of scope; nếu xảy ra, `trackSocket()` theo dõi socket mới ở lần gọi kế tiếp, và giới hạn `CLEANUP_TIMEOUT_MS` của `releaseWhenClosed` vẫn chặn trên.
- `connect()` bọc `connection.connect(cb)`; khi `err` có, adapter reject bằng lỗi bọc mang số lỗi server để classifier nhìn thấy (classifier chỉ nhận `ErrorLike` từ chuỗi lỗi, không đọc state của session):

  ```ts
  connection.connect((err) => {
    if (!err) return resolve()
    reject(Object.assign(new Error('SQL Server connection failed'), {
      code: (err as { code?: string }).code,          // ELOGIN, ETIMEOUT, EENCRYPT, ESOCKET…
      serverErrorNumbers: [...this.serverErrorNumbers],
      cause: err,                                     // chuỗi lỗi vẫn có mã Node (ECONNREFUSED…) của lỗi gốc
    }))
  })
  ```

  Message bọc cố định, không chứa host/user; message gốc của driver không được log (4.4).
- `ping()` = `connection.execSql(new Request(TEST_QUERY, cb))`.
- `close()` = `isClosed()` → resolve; ngược lại đăng ký `connection.once('end', resolve)` **trước**, rồi gọi `connection.close()`. Vì `'end'` chỉ phát một lần và session đã đánh dấu `ended` từ listener cố định, không có đường nào chờ một `'end'` đã phát.
- `destroy()` = `this.trackSocket(); aborted = true; ended = true; connection.close()`; thêm `connection.socket?.destroyed || connection.socket?.destroy()` để mỗi lần gọi lặp vẫn hủy socket nếu còn. `close()` cũng gọi `this.trackSocket()` trước khi làm gì khác.
- `whenClosed()` = `this.trackSocket(); this.maybeMarkClosed(); return this.closedPromise`. Nếu điều kiện đã thỏa (cả `'end'` và `'close'` đã phát trước lời gọi) thì promise đã/được resolve ngay trong lời gọi này, không chờ sự kiện nào nữa. Chưa từng có socket (abort trong DNS/TCP; socket đang chờ đã bị connector `destroy()` đồng bộ trong `onAbort`) → chỉ cần `'end'`.

pg và mysql2 đã thỏa cùng quy tắc mà không cần cờ thêm: `rawSocket` được lấy và `rawSocket.once('close', markClosed)` được gắn ngay trong `createSession`, trước khi `connect()` chạy (pg: socket tạo trong constructor `Connection` nhưng chỉ `connect` trong `client.connect()`; mysql2: `Net.connect` chạy trong constructor nhưng `'close'` chỉ phát bất đồng bộ sau khi hàm đồng bộ `createSession` trả về). Vì listener có trước mọi `'close'` khả dĩ và `markClosed` dính, `whenClosed()` của hai adapter này chỉ cần trả `closedPromise`. Socket `TLSSocket` thay thế không cần theo dõi riêng vì hủy nó cũng đóng `rawSocket` (mục trên).

`encrypt: false` + server bắt buộc mã hóa → `EENCRYPT` → `TLS_ERROR` (đã kiểm `performTlsNegotiation`); `encrypt: true` không bao giờ hạ xuống plaintext. `maxRetriesOnTransientErrors: 0` bắt buộc (mặc định 3 sẽ retry login).

Tên option và mã lỗi trong mục này đã đối chiếu với phiên bản pin; người triển khai chỉ cần đối chiếu lại nếu phiên bản cài thực tế khác pin, và ghi khác biệt vào báo cáo bàn giao.

### 4.6 Phân loại lỗi

`collectErrorChain(error)`: duyệt theo chiều sâu `error`, `.cause`, `.originalError`, `.errors[]` (AggregateError), tối đa độ sâu 5, chống vòng lặp bằng `Set`; mỗi phần tử rút gọn thành `ErrorLike { code?: string | number; errno?: number; number?: number; sqlState?: string; name?: string; serverErrorNumbers?: number[] }` (không lấy message, trừ ngoại lệ có danh sách cố định bên dưới). `serverErrorNumbers` chỉ được chép khi là mảng số (lọc `Number.isInteger`), do adapter SQL Server gắn (4.5).

Quy tắc `ELOGIN` của SQL Server (`classifyDriverError`, theo thứ tự ưu tiên, trên `serverErrorNumbers` của phần tử có `code === 'ELOGIN'`):

1. Có `4060` → `DATABASE_NOT_FOUND` (bất kể có 18456 đi kèm).
2. Có một trong `18456, 18452, 18486, 18487, 18488` → `AUTH_FAILED`.
3. Mảng rỗng hoặc thiếu → `AUTH_FAILED`.
4. Có số khác (không thuộc hai nhóm trên) → `CONNECTION_FAILED`.

Thứ tự quyết định (`classifyTestError`):

1. `PhaseTimeoutError` → code của pha.
2. Với từng phần tử chuỗi, `adapter.classifyDriverError`; kết quả đầu tiên khác `undefined` thắng.
3. Mapping mã Node chung trên toàn chuỗi theo độ ưu tiên: TLS > HOST_NOT_FOUND > CONNECTION_REFUSED > CONNECT_TIMEOUT.
4. Ngoại lệ không có mã (chỉ khi cả chuỗi không có `code`): danh sách message cố định so khớp chính xác, khai báo trong adapter tương ứng (chỉ một mục: `pg` `'The server does not support SSL connections'` → `TLS_ERROR`, đã kiểm `pg/lib/connection.js` 8.23.1). Không có fallback message cho timeout: timer pha của test service luôn thắng timeout dự phòng của driver (`+ DRIVER_TIMEOUT_GRACE_MS`).
5. Còn lại → `CONNECTION_FAILED`.

| Mã test | Node chung | PostgreSQL (`code` = SQLSTATE) | MySQL (`code`/`errno`) | SQL Server |
|---|---|---|---|---|
| `AUTH_FAILED` | — | `28P01`, `28000` | `ER_ACCESS_DENIED_ERROR` (1045) | `ELOGIN` với `serverErrorNumbers` chứa 18456/18452/18486/18487/18488 và không chứa 4060; `ELOGIN` không có số → `AUTH_FAILED` |
| `DATABASE_NOT_FOUND` | — | `3D000` | `ER_BAD_DB_ERROR` (1049), `ER_DBACCESS_DENIED_ERROR` (1044: đúng credentials nhưng không được truy cập database, cũng là kết quả thường gặp khi database không tồn tại) | `ELOGIN` với `serverErrorNumbers` chứa 4060 (ưu tiên hơn 18456) |
| `TLS_ERROR` | mã bắt đầu `ERR_TLS_`, `ERR_SSL_`, `CERT_`; `DEPTH_ZERO_SELF_SIGNED_CERT`, `SELF_SIGNED_CERT_IN_CHAIN`, `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, `UNABLE_TO_GET_ISSUER_CERT_LOCALLY`, `HOSTNAME_MISMATCH`; `EPROTO` khi `tlsEnabled` | danh sách message ở bước 4 | `HANDSHAKE_NO_SSL_SUPPORT` | `EENCRYPT` |
| `HOST_NOT_FOUND` | `ENOTFOUND`, `EAI_AGAIN`, `EAI_NONAME` | | | |
| `CONNECTION_REFUSED` | `ECONNREFUSED` | | | |
| `CONNECT_TIMEOUT` | `ETIMEDOUT` ở pha connect | — (timer pha) | `ETIMEDOUT` (connectTimeout) | `ETIMEOUT` ở pha connect |
| `TEST_TIMEOUT` | — | `57014` (statement_timeout) | `PROTOCOL_SEQUENCE_TIMEOUT` | `ETIMEOUT` ở pha query |
| `INVALID_CONFIG` | lỗi ném đồng bộ trong `createSession` | | | |
| `CONNECTION_FAILED` | mọi trường hợp khác (`ECONNRESET`, `EHOSTUNREACH`, `53300` quá nhiều kết nối…) | | | `ELOGIN` với số lỗi không thuộc hai nhóm trên |

`classifyTestError` và `classifyDriverError` là hàm thuần, unit test bằng lỗi giả lập có đúng mã driver (AC34).

### 4.7 Module

`DatabaseConnectionsModule`: `controllers: [DatabaseConnectionsController]`, `providers: [DatabaseConnectionsService, DatabaseCredentialsService, DatabaseConnectionTestService, TestConcurrencyLimiter, databaseAdaptersProvider]`. `PrismaModule` và `ConfigModule` là global. Thêm vào `imports` của `AppModule` sau `DatasourcesModule`. Không export provider nào (không module khác dùng trong phase 1). Không có `onModuleInit` nào mở kết nối ngoài (FR-G9).

## 5. Frontend: dữ liệu

### 5.1 Types, constants

`types/database-connection.types.ts`: `DatabaseType`, `DatabaseTestStatus = 'SUCCESS' | 'FAILED'`, `DatabaseTestErrorCode` (9 mã), `DatabaseConnection` (đúng shape 3.4), `DatabaseConnectionPage { items; total; offset; limit }`, `DatabaseConnectionListParams { q?: string; offset: number; limit: number }`, `DatabaseConnectionConfigPayload`, `CreateDatabaseConnectionPayload`, `UpdateDatabaseConnectionPayload` (Partial, `password?`), `DraftDatabaseConnectionTestPayload`, `SavedDatabaseConnectionTestPayload { override?: DatabaseConnectionConfigPayload & { password?: string } }`, `DatabaseConnectionTestResult`.

`constants/database-connection.constants.ts`: `DATABASE_TYPES = ['POSTGRESQL','MYSQL','SQL_SERVER'] as const`, `DATABASE_TYPE_LABELS` (`PostgreSQL`, `MySQL`, `SQL Server` — tên sản phẩm, không dịch), `DEFAULT_DATABASE_PORTS = { POSTGRESQL: 5432, MYSQL: 3306, SQL_SERVER: 1433 }`, `DATABASE_CONNECTION_LIMITS = { name: 150, host: 253, databaseName: 128, username: 128, password: 512, search: 200 }`, `CONNECT_TIMEOUT_SECONDS = { min: 1, max: 60, default: 10 }`, `DATABASE_CONNECTIONS_PAGE_SIZE = 20`, `SEARCH_DEBOUNCE_MS = 300`, `DATABASE_TEST_ERROR_CODES`.

### 5.2 Service

`services/database-connection.service.ts` (chỉ dùng `api`, `withQuery` từ `@/services/api`):

```ts
const base = (projectId: string) => `/projects/${projectId}/database-connections`
listDatabaseConnections(projectId, params, signal) → api.get<DatabaseConnectionPage>(withQuery(base(projectId), { q: params.q || undefined, offset, limit }), { signal })
createDatabaseConnection(projectId, payload)        → api.post<DatabaseConnection>(base(projectId), payload)
updateDatabaseConnection(projectId, id, payload)    → api.patch<DatabaseConnection>(`${base}/${id}`, payload)
deleteDatabaseConnection(projectId, id)             → api.delete<{ id: string }>(`${base}/${id}`)
testDraftDatabaseConnection(projectId, payload)     → api.post<DatabaseConnectionTestResult>(`${base}/test`, payload)
testSavedDatabaseConnection(projectId, id, payload = {}) → api.post<DatabaseConnectionTestResult>(`${base}/${id}/test`, payload)
```

Không có hàm get detail ở FE: form sửa dùng dữ liệu của dòng trong list (đã đủ field công khai); endpoint detail vẫn có ở BE.

### 5.3 Query keys và hooks

```ts
export const databaseConnectionKeys = {
  all: ['database-connections'] as const,
  project: (projectId: string) => [...databaseConnectionKeys.all, projectId] as const,
  lists: (projectId: string) => [...databaseConnectionKeys.project(projectId), 'list'] as const,
  list: (projectId: string, params: DatabaseConnectionListParams) => [...databaseConnectionKeys.lists(projectId), params] as const,
}
```

- `useDatabaseConnections(projectId, params)`: `useQuery({ queryKey: list(projectId, params), queryFn: ({ signal }) => listDatabaseConnections(projectId, params, signal), placeholderData: (previous, previousQuery) => previousQuery?.queryKey[1] === projectId ? previous : undefined })`. Giữ trang cũ khi đổi trang/tìm kiếm trong cùng project, không bao giờ hiển thị dữ liệu của project khác.
- `useDatabaseConnectionMutations.ts` xuất `useCreateDatabaseConnection(projectId)`, `useUpdateDatabaseConnection(projectId)`, `useDeleteDatabaseConnection(projectId)`, `useTestDraftDatabaseConnection(projectId)`, `useTestSavedDatabaseConnection(projectId)`. Tất cả `gcTime: 0` (biến chứa password không ở lại mutation cache khi component unmount). Create/update/delete/test-đã-lưu-không-override: `onSuccess` → `invalidateQueries({ queryKey: databaseConnectionKeys.lists(projectId) })`. Delete thất bại với 404 cũng invalidate (dòng đã mất ở nơi khác). Test override và test nháp không invalidate (không đổi DB).
- Không ghi bất kỳ giá trị nào vào `storage`, Zustand persist hay URL.

### 5.4 Schema, mapper, utils

`schemas/database-connection.schema.ts`:

```ts
export function createDatabaseConnectionSchema(mode: 'create' | 'edit') {
  return z.object({
    name: requiredText(150),
    type: z.enum(DATABASE_TYPES),
    host: requiredText(253).refine(isValidDatabaseHost, { message: validationMessage('databaseConnections.validation.host') }),
    port: integerInRange(1, 65535),
    databaseName: requiredText(128),
    username: requiredText(128),
    password: mode === 'create'
      ? secretText(512)
      : z.string().max(512, validationMessage('validation.maxLength', { max: 512 })),  // rỗng = giữ password
    tlsEnabled: z.boolean(),
    tlsVerifyCertificate: z.boolean(),
    connectTimeoutSeconds: integerInRange(1, 60),
  })
}
export type DatabaseConnectionFormValues = z.input<ReturnType<typeof createDatabaseConnectionSchema>>
export const TEST_FIELD_NAMES = ['type','host','port','databaseName','username','password','tlsEnabled','tlsVerifyCertificate','connectTimeoutSeconds'] as const
```

`utils/database-host.utils.ts`: `isValidDatabaseHost` theo đúng quy tắc 3.3.

`utils/database-connection.mapper.ts` (tự trim vì nút Test đọc `getValues()` chưa qua resolver):

- `toFormValues(connection | null)`: tạo mới → `{ name: '', type: 'POSTGRESQL', host: '', port: 5432, databaseName: '', username: '', password: '', tlsEnabled: false, tlsVerifyCertificate: true, connectTimeoutSeconds: 10 }`; sửa → giá trị của connection, `connectTimeoutSeconds = ms / 1000` (BE bảo đảm bội số của 1000 nhờ `@IsDivisibleBy(1000)` + CHECK 1000–60000, nên không cần làm tròn; nếu vẫn gặp giá trị lẻ từ dữ liệu ghi ngoài API thì `clamp(round(...), 1, 60)` làm phòng thủ), **`password: ''`** luôn.
- `toConfigPayload(values)`: trim host/databaseName/username, `tlsVerifyCertificate: values.tlsEnabled ? values.tlsVerifyCertificate : true`, `connectTimeoutMs: seconds * 1000`.
- `toCreatePayload(values)` = `{ name: trim, ...toConfigPayload, password }` (password không trim).
- `toUpdatePayload(values)` = như create nhưng **không có key `password`** khi `values.password === ''`.
- `toDraftTestPayload(values)` = `{ ...toConfigPayload, password }`.
- `toTestOverridePayload(values)` = `{ override: { ...toConfigPayload, ...(values.password !== '' && { password }) } }`. `toConfigPayload` luôn trả đủ tám field kết nối (gồm `tlsEnabled`, `tlsVerifyCertificate`, `connectTimeoutMs`), khớp với override DTO bắt buộc ở BE (mục 3.2); test mapper kiểm cả tám key có mặt.

`utils/database-connection.utils.ts`:

- `nextPortForType(previousType, nextType, currentPort)`: trả `DEFAULT_DATABASE_PORTS[nextType]` nếu `currentPort` không phải số hữu hạn hoặc bằng `DEFAULT_DATABASE_PORTS[previousType]`; ngược lại trả `currentPort` (FR-D5, AC15).
- `connectionFingerprint(values)`: `JSON.stringify` các field trong `TEST_FIELD_NAMES` sau khi qua `toConfigPayload` + password. Chỉ giữ trong bộ nhớ component.
- `toServerPagination({ total, page, pageSize, setPage, setPageSize })` → object đủ field `PaginationControls` của `ListPagination` (`totalPages = max(1, ceil(total / pageSize))`, `rangeStart`, `rangeEnd`).

`utils/database-connection-errors.ts`:

- `databaseTestErrorKey(code?)` → `databaseConnections.testErrors.<CODE>`, mã lạ → `CONNECTION_FAILED`.
- `getDatabaseConnectionErrorMessage(t, error, fallbackKey)`: `ApiError` có `code` thuộc `{ PROJECT_NOT_FOUND, DATABASE_CONNECTION_NOT_FOUND, DATABASE_CONNECTION_NAME_TAKEN, DATABASE_CREDENTIALS_UNREADABLE, DATABASE_CREDENTIALS_KEY_MISSING, DATABASE_TEST_BUSY }` → `t('databaseConnections.errors.<CODE>')`; `status === 403` → `errors.forbidden`; `status === 429` không code → `errors.rateLimited`; còn lại `getErrorMessage(error, t(fallbackKey))` (đã gồm lỗi mạng `errors.network`).

## 6. Frontend: UI

### 6.1 Route và page

- `ROUTE_PATTERNS.projectDatabase = '/projects/:projectId/database'`, `paths.projectDatabase = (projectId) => \`/projects/${projectId}/database\``.
- `router.tsx`: `const projectDatabasePage = lazy(() => import('@/pages/ProjectDatabasePage'))` (theo cách khai báo hiện có), thêm `{ path: ROUTE_PATTERNS.projectDatabase, element: lazyRoute(projectDatabasePage, {}) }` ngay sau `projectDashboard` trong nhóm `PermissionRoute designerAccess` (dưới `ProtectedRoute`: chưa đăng nhập → login rồi quay lại đúng URL, AC4).
- `ProjectDatabasePage`: đọc `projectId` từ `useParams`; không có → `Navigate` về `ROUTES.projects`. Render `<ProjectDatabaseScreen key={projectId} projectId={projectId} />` (component trong cùng file page, không export) để đổi project là remount toàn bộ: search, page, form, dialog, mutation, kết quả test của project trước bị bỏ (FR-J8).
- Bố cục: `<div className="flex h-dvh overflow-hidden bg-background text-foreground">` + `<ProjectNavRail … activeId="database" />` + `<main className="flex min-w-0 flex-1 flex-col overflow-y-auto p-3 sm:p-6">`. Đầu `main`: `Button asChild variant="ghost" size="sm"` + `Link` về `ROUTES.projects` (label `projects.backToProjects`), tên project từ `useProject(projectId)`.
- Trạng thái project: đang tải → `LoadingState`; lỗi (403/404/mạng) → khối lỗi `role="alert"` với `getDatabaseConnectionErrorMessage` + link về danh sách project, không render list. Có project → `<DatabaseConnectionsView projectId canManage={project.accessPermission === 'ADMIN'} />`. Quyền thật vẫn do BE kiểm (403 với API ghi).

### 6.2 Rail và mục Database

`constants/project-nav.constants.ts`: chuyển mảng `TABS` khỏi `DesignerProjectSidebar.tsx` thành `PROJECT_NAV_ITEMS`, mỗi phần tử thêm `kind: 'tab' | 'dialog' | 'route'`. Thêm `{ id: 'database', kind: 'route', labelKey: 'designer.sidebar.databaseLabel', shortLabelKey: 'designer.sidebar.database', icon: DatabaseZap }` **ngay sau** `communication`. `tags`, `languages`, `access` là `dialog`; các mục còn lại là `tab`. Type `ProjectNavItemId = ProjectSidebarTab | 'database'`; `ProjectSidebarTab`, `VALID_SIDEBAR_TABS` và `parseSidebarTab` **không đổi**, nên `database` không bao giờ được persist làm tab (AC3).

`components/sidebar/ProjectNavRail.tsx` (named export): props `{ isItemActive: (id) => boolean; onSelect: (id) => void }`. Render đúng `<nav aria-label={t('designer.sidebar.projectTabsAria')}>` và class hiện tại (rộng 86px, cuộn dọc, safe-area). Mỗi mục dùng `<Button type="button" variant="ghost">` với cùng class layout/active/hover hiện có (thêm `h-auto whitespace-normal` để thắng size mặc định của Button), `title`/`aria-label` = label đầy đủ, `aria-current="page"` khi mục `route` đang active. Giao diện phải trùng với hiện tại; kiểm tra thủ công ở theme sáng/tối.

`DesignerProjectSidebar`: thay khối `<nav>` bằng `<ProjectNavRail>`; giữ nguyên logic `isActive` cũ (database không bao giờ active trong designer); `onSelect('database')` → `navigate(paths.projectDatabase(projectId), { state: { returnScreenId: screenId, returnProjectId: projectId } })` (`screenId` là prop sẵn có của component). Collapse/expand, tooltip, tab panel, dialog không đổi. Rail ẩn cùng sidebar khi collapse như hiện tại.

Trên trang Database, đích quay về là `target = returnScreenId ? paths.designer(returnScreenId) : paths.project(projectId)`, với `returnScreenId = readReturnScreenId(location.state, projectId)` đọc một lần khi mount (giữ trong `useRef`; state mất khi refresh/truy cập trực tiếp URL → dùng `paths.project`). `onSelect(id)`:

- `database` → không làm gì.
- `tab` → `setPreference('leftSidebarTab', id)`, `setPreference('leftSidebarOpen', true)` (qua `useDesignerPreferences.getState()`), `navigate(target)`; designer khôi phục đúng tab trên màn hình đang sửa trước đó (hoặc màn hình khởi động khi không có `returnScreenId`).
- `dialog` → `setPreference('leftSidebarOpen', true)` rồi `navigate(target, { state: { projectPanel: id } })`.

`utils/project-nav.utils.ts`:

- `readProjectPanelIntent(state: unknown): 'tags' | 'languages' | 'access' | null` (chỉ nhận đúng ba giá trị).
- `readReturnScreenId(state: unknown, projectId: string): string | null`: chỉ trả khi `state` là object có `returnProjectId === projectId` và `returnScreenId` là chuỗi UUID (regex UUID chung). State của project khác (back/forward lạ) bị bỏ qua. Nếu màn hình đó đã bị xóa, designer page xử lý như truy cập URL designer không hợp lệ hiện nay (không thêm xử lý riêng). `useOpenProjectDesigner` (`features/projects/hooks/useOpenProjectDesigner.ts`) chuyển tiếp intent hợp lệ khi điều hướng sang designer:

  - Thêm `useLocation` (từ `react-router-dom`, cùng import với `useNavigate`). Đọc intent **một lần** khi hook mount: `const intentRef = useRef(readProjectPanelIntent(location.state))` (giữ trong ref để refetch/re-render không đọc lại và để không phải thêm `location` vào dependency của effect). Tính `const designerState = intentRef.current ? { projectPanel: intentRef.current } : undefined` bên trong effect.
  - Truyền `state: designerState` ở **cả hai** lời gọi `navigate(paths.designer(...))` hiện có: nhánh màn hình khởi động sẵn có (`navigate(paths.designer(startup.id), { replace: true, state: designerState })`) và nhánh tạo màn hình mặc định (`createScreen(...).then((screen) => navigate(paths.designer(screen.id), { replace: true, state: designerState }))`). Lời gọi `navigate(ROUTES.projects, { replace: true })` khi thiếu `projectId` không đổi. Guard `started` và xử lý lỗi `createScreen` giữ nguyên.
  - Không có intent (state rỗng/lạ) → `state: undefined`, hành vi trùng với hiện tại.
- `DesignerProjectSidebar` đọc intent một lần khi mount (`useLocation`), mở dialog tương ứng (`setDataManagerOpen` / `setLocalizationDialogOpen` / `setAccessOpen`) rồi xóa state bằng `navigate(location.pathname + location.search, { replace: true, state: null })` để refresh/back không mở lại.

### 6.3 Trang danh sách (`DatabaseConnectionsView`)

State: `search` (input), `debouncedSearch = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS)`, `page`, `pageSize` (mặc định 20, `PAGE_SIZE_OPTIONS`), `formState: { connection: DatabaseConnection | null } | null`, `deleting: DatabaseConnection | null`. `debouncedSearch` đổi → `setPage(1)`. `params = { q: debouncedSearch || undefined, offset: (page - 1) * pageSize, limit: pageSize }`. Khi `data.total > 0` và `offset >= data.total` (xóa dòng cuối của trang cuối) → `setPage(totalPages)`.

Header: `h1` `databaseConnections.title` ("Database"), mô tả `databaseConnections.description` ("Quản lý kết nối cơ sở dữ liệu của dự án"), nút "Thêm kết nối" (icon `Plus`) chỉ render khi `canManage` (spec cho phép disabled/hidden; chọn ẩn như requirements FR-C1). Dưới header: `SearchField` (placeholder `databaseConnections.searchPlaceholder`) + nút refresh icon (`aria-label`, quay khi `isFetching`).

Thân:

- `isLoading` → `LoadingState`.
- `isError` → `ErrorBanner message={getDatabaseConnectionErrorMessage(t, error, 'databaseConnections.loadError')}` + `Button variant="outline"` "Thử lại" gọi `refetch()`.
- `items.length === 0` và không tìm kiếm → `EmptyState` icon `DatabaseZap`, tiêu đề "Dự án chưa có kết nối database", mô tả ngắn, `action` = nút thêm khi `canManage`.
- `items.length === 0` khi tìm kiếm → `EmptyState` "Không có kết nối phù hợp", không có nút thêm.
- Có dữ liệu → card (cùng class card của `ConnectionsPage`) chứa `DatabaseConnectionsTable` + `ListPagination pagination={toServerPagination(...)} itemsLabel={t('pagination.databaseConnections')}`.

`DatabaseConnectionsTable` (primitives `table.tsx`): cột Tên kết nối · Loại database (`DATABASE_TYPE_LABELS`) · Máy chủ:cổng (`host:port`, IPv6 hiển thị `[host]:port`, `font-mono`) · Tên database · Kết quả kiểm tra gần nhất · Thời điểm kiểm tra (`formatDateParts(lastTestedAt, i18n.language)` → "date time"; null → "—") · Thao tác (chỉ khi `canManage`). Table nằm trong wrapper `overflow-auto` sẵn có nên cuộn ngang ở màn hình hẹp (900px/600px).

`DatabaseConnectionRow` (một component mỗi dòng, `key={id}`): sở hữu một `useTestSavedDatabaseConnection(projectId)` riêng nên nhiều dòng có thể test song song (BE vẫn giới hạn 2/project). Nút Test (icon `PlugZap`, `aria-label` có tên connection) disabled khi `isPending`; gọi `mutate({ id }, { onSuccess, onError })` — callback của `mutate` không chạy nếu dòng đã unmount (đổi project/trang), nên không có toast lạc. Thành công → `toast.success`/`toast.warning` (thất bại kết nối) với thông báo dịch theo code; lỗi HTTP → `toast.error(getDatabaseConnectionErrorMessage(...))`. Nút Sửa (`Pencil`) mở form; nút Xóa (`Trash2`) mở dialog xóa. Ba nút là `Button size="icon-sm" variant="ghost"` với `aria-label` + `title`.

`DatabaseTestStatusBadge({ status, errorCode, pending })`: `pending` → `Badge variant="info"` + `Loader2` quay, "Đang kiểm tra"; `null` → `offline` "Chưa kiểm tra"; `SUCCESS` → `active` "Kiểm tra thành công"; `FAILED` → `destructive` "Kiểm tra thất bại" kèm dòng chữ nhỏ thông báo dịch theo `lastTestErrorCode` (không chỉ ở `title`, để screen reader đọc được). Không dùng chữ online/offline/"Đang kết nối"; cột có tiêu đề "Kết quả kiểm tra gần nhất" và thời điểm riêng (FR-C7).

`DeleteDatabaseConnectionDialog`: `AlertDialog` nêu tên connection; nút xác nhận `variant="destructive"` disabled khi pending; thành công → toast + đóng; lỗi → hiển thị trong dialog (`FormErrorAlert`), 404 → đóng + invalidate.

### 6.4 Form (`DatabaseConnectionFormDialog`)

Bọc theo pattern `ConnectionFormDialog`: `<Dialog open onOpenChange={handleOpenChange}>{open && <DatabaseConnectionForm key={connection?.id ?? 'new'} … />}</Dialog>`. Form unmount khi đóng hoặc đổi connection nên mọi giá trị, kể cả password, bị xóa (FR-D8). `useForm({ resolver: zodResolver(schema), defaultValues: toFormValues(connection), mode: 'onTouched' })`.

Đóng/hủy (Hủy, Esc, overlay, nút X): đang lưu → bỏ qua; `formState.isDirty` → `window.confirm(t('databaseConnections.form.discardConfirm'))` (pattern `AgentSettingsDialog`); sạch → đóng. Form báo trạng thái dirty/pending lên dialog qua callback `onStateChange` để `handleOpenChange` quyết định.

Field (theo thứ tự; mọi control có `label`, lỗi inline qua `useFieldError`):

1. Tên kết nối — `Input` `maxLength=150`, required.
2. Loại database — `FormSelect` ba lựa chọn. `onValueChange(next)`: `setValue('port', nextPortForType(previousTypeRef.current, next, getValues('port')), { shouldValidate: true, shouldDirty: true })`, rồi `previousTypeRef.current = next`.
3. Host — `Input` `font-mono`, `autoComplete="off"`, `spellCheck={false}`, hint "Tên máy hoặc địa chỉ IP, không kèm giao thức, cổng hay đường dẫn".
4. Port — `Input type="number" inputMode="numeric" min=1 max=65535`, `register('port', { valueAsNumber: true })` (rỗng → NaN → lỗi "bắt buộc").
5. Tên database.
6. Username — `autoComplete="off"`, hint "Chỉ hỗ trợ đăng nhập bằng username/password; chưa hỗ trợ Windows Integrated Authentication".
7. Password — `DatabasePasswordField`: `Input type={revealed ? 'text' : 'password'}` `autoComplete="new-password"` (trình duyệt không tự điền mật khẩu đăng nhập designer), `spellCheck={false}`; nút hiện/ẩn `Button variant="ghost" size="icon-xs"` đặt tuyệt đối bên phải (như nút xóa của `SearchField`), `aria-label` "Hiện/Ẩn mật khẩu", `aria-pressed={revealed}`. Tạo mới: required. Sửa và `hasPassword`: dưới label hiển thị dòng "Đã lưu mật khẩu" (`form.passwordSaved`, icon `KeyRound`) và hint `form.passwordSavedHint` ("Để trống để giữ mật khẩu hiện tại. Chưa hỗ trợ đổi thành mật khẩu rỗng."), nối vào input bằng `aria-describedby`.
8. TLS — `Switch` "Sử dụng TLS" (`aria-describedby` hint) qua `Controller`. Bật → nếu trước đó tắt thì `setValue('tlsVerifyCertificate', true)`. Bên dưới, `Switch` "Xác minh chứng chỉ máy chủ" `disabled={!tlsEnabled}`; hint khi tắt xác minh: "Chấp nhận chứng chỉ tự ký; kết nối vẫn được mã hóa nhưng không chống được giả mạo máy chủ."
9. Nâng cao — `Button variant="ghost"` có `aria-expanded`, `aria-controls`, mặc định thu gọn; mở tự động khi `errors.connectTimeoutSeconds` có lỗi. Bên trong: "Thời gian chờ kết nối (giây)" `Input type="number"` `valueAsNumber`, 1–60, hint "Thời gian chờ thiết lập kết nối. Mỗi lần kiểm tra còn giới hạn thêm 5 giây cho truy vấn kiểm tra."

Kết quả test và lỗi server hiển thị trên footer. Footer: Hủy (`outline`) · Test connection (`outline`, icon `PlugZap`) · Lưu / Lưu thay đổi (`submit`).

Luồng Lưu: `handleSubmit(values => create ? createMutation.mutateAsync(toCreatePayload) : updateMutation.mutateAsync({ id, payload: toUpdatePayload }))`. Thành công → `toast.success`, `mutation.reset()`, đóng. 409 `DATABASE_CONNECTION_NAME_TAKEN` → `setError('name', { message: validationMessage('databaseConnections.errors.DATABASE_CONNECTION_NAME_TAKEN') })`; lỗi khác → `setError('root.server', { message })` hiển thị bằng `FormErrorAlert`. Giá trị đã nhập không bị reset (FR-D14). Lưu không gọi test và cho phép khi chưa test/test lỗi (FR-D11).

Luồng Test:

```ts
const watched = useWatch({ control, name: TEST_FIELD_NAMES })
const fingerprint = useMemo(() => connectionFingerprint(…watched), [watched])
const fingerprintRef = useRef(fingerprint); fingerprintRef.current = fingerprint
// Một state duy nhất cho kết quả HOẶC lỗi HTTP của lần test, luôn gắn với fingerprint lúc bắt đầu.
type FormTestState = { fingerprint: string; result?: DatabaseConnectionTestResult; error?: string }
const [testState, setTestState] = useState<FormTestState | null>(null)
const visibleTest = testState?.fingerprint === fingerprint ? testState : null   // chỉ render khi khớp

async function runTest() {
  if (testMutation.isPending) return                       // chặn test trùng
  if (!(await trigger(TEST_FIELD_NAMES))) return           // chỉ test cấu hình hợp lệ
  const values = getValues(); const started = fingerprintRef.current
  setTestState(null)
  testMutation.mutate(
    create ? { kind: 'draft', payload: toDraftTestPayload(values) }
           : { kind: 'saved', id: connection.id, payload: toTestOverridePayload(values) },
    { onSuccess: (result) => { if (fingerprintRef.current === started) setTestState({ fingerprint: started, result }) },
      onError:   (error)  => { if (fingerprintRef.current === started)
                                 setTestState({ fingerprint: started,
                                   error: getDatabaseConnectionErrorMessage(t, error, 'databaseConnections.form.testFailed') }) } },
  )
}
```

`testState` là state cục bộ của `DatabaseConnectionForm`, nên mất cùng form khi đóng/chuyển connection (form unmount theo `key`, mục trên). Không có state `testError` riêng.

- Hook test trong form là một hook gộp (`useDatabaseConnectionFormTest(projectId)`) chọn service draft/saved theo `kind`; `gcTime: 0`; không invalidate (cả hai trường hợp đều không ghi DB). Form sửa luôn gửi `override` (kể cả khi chưa sửa gì) nên test trong form không bao giờ ghi `lastTest*`; ghi kết quả chỉ qua nút Test trên dòng.
- Nút Test `disabled={testMutation.isPending || saving}`, hiển thị `Loader2` + "Đang kiểm tra…" khi pending.
- Kết quả và lỗi chỉ render qua `visibleTest` (khi `testState.fingerprint === fingerprint`); sửa bất kỳ field kết nối nào là kết quả **hoặc lỗi HTTP** cũ biến mất ngay, và phản hồi về muộn của cấu hình cũ bị bỏ (AC23). Đổi tên không đổi fingerprint.
- `visibleTest.result.success`: khối `role="status"` "Kết nối thành công (123 ms)"; `visibleTest.result` thất bại: `role="alert"` thông báo theo `errorCode` + thời lượng; `visibleTest.error` (lỗi HTTP 503, 429, 409 unreadable, mạng): `role="alert"` với message đó.
- `useEffect(() => () => { testMutation.reset(); createMutation.reset(); updateMutation.reset() }, [])` khi unmount.

### 6.5 i18n

Quy tắc bắt buộc (finding 8):

- Mọi key dưới đây phải có chuỗi thật, không placeholder, ở cả `vi.ts`, `en.ts`, `zh.ts`. `TranslationResource = typeof vi` chỉ bắt thiếu key; test `i18n-database-connections.test.ts` (Vitest) duyệt đệ quy `databaseConnections` của ba locale và fail nếu có giá trị rỗng, bằng `'…'`, hoặc trùng hệt chuỗi `vi` theo quy tắc sau:
  - `zh` phải khác `vi` ở mọi key (bảng dưới thỏa điều này).
  - `en` phải khác `vi` trừ allowlist tường minh (đường dẫn tương đối trong `databaseConnections`): `const ALLOW_SAME_AS_VI = ['title', 'form.username', 'form.test', 'form.testFailedWithDuration', 'toast.testFailed']`. Các key này trùng là có chủ đích (từ mượn "Database"/"Username", chuỗi "Test connection" bắt buộc nguyên văn theo spec D, chuỗi chỉ gồm placeholder).
  - Miễn trừ chung cho cả `en` và `zh`: giá trị mà sau khi bỏ mọi `{{…}}` chỉ còn khoảng trắng và dấu câu (`/^[\s\p{P}\p{S}]*$/u`).
  - `designer.sidebar.*` và `pagination.*` nằm ngoài `databaseConnections` nên không thuộc phạm vi so sánh; test chỉ kiểm chúng không rỗng ở ba locale.
- Chuỗi `vi` trích từ spec C/D là bắt buộc nguyên văn: `title` "Database", `description` "Quản lý kết nối cơ sở dữ liệu của dự án", `add` "Thêm kết nối", `form.passwordSaved` "Đã lưu mật khẩu", `form.cancel` "Hủy", `form.test` "Test connection", `form.save` "Lưu", `form.saveChanges` "Lưu thay đổi", bốn nhãn `status.*`, nhãn cột như spec C.2.
- Tên sản phẩm (PostgreSQL, MySQL, SQL Server, TLS) không dịch. Placeholder `{{name}}`, `{{duration}}`, `{{message}}` giữ nguyên ở mọi ngôn ngữ.
- Ba locale đang có thay đổi dở của người dùng: chèn khối `databaseConnections` thành key cấp cao mới và hai key vào `designer.sidebar`, một key vào `pagination`; không đụng dòng khác.

| Key | vi | en | zh |
|---|---|---|---|
| `designer.sidebar.database` | Database | Database | 数据库 |
| `designer.sidebar.databaseLabel` | Database: kết nối cơ sở dữ liệu | Database: database connections | 数据库：数据库连接 |
| `pagination.databaseConnections` | kết nối | connections | 个连接 |
| `title` | Database | Database | 数据库 |
| `description` | Quản lý kết nối cơ sở dữ liệu của dự án | Manage the project's database connections | 管理项目的数据库连接 |
| `add` | Thêm kết nối | Add connection | 添加连接 |
| `refresh` | Làm mới | Refresh | 刷新 |
| `retry` | Thử lại | Retry | 重试 |
| `searchPlaceholder` | Tìm theo tên, máy chủ hoặc tên database | Search by name, host or database name | 按名称、主机或数据库名称搜索 |
| `loading` | Đang tải kết nối… | Loading connections… | 正在加载连接… |
| `loadError` | Không tải được danh sách kết nối | Could not load the connection list | 无法加载连接列表 |
| `backToProjects` dùng key sẵn có `projects.backToProjects` | — | — | — |
| `empty.title` | Dự án chưa có kết nối database | This project has no database connections yet | 该项目尚无数据库连接 |
| `empty.description` | Thêm kết nối để lưu cấu hình và kiểm tra truy cập tới database bên ngoài. | Add a connection to store its settings and test access to an external database. | 添加连接以保存配置并测试对外部数据库的访问。 |
| `empty.noMatchTitle` | Không có kết nối phù hợp | No matching connections | 没有匹配的连接 |
| `empty.noMatchDescription` | Thử từ khóa khác hoặc xóa ô tìm kiếm. | Try another keyword or clear the search. | 请尝试其他关键字或清除搜索。 |
| `columns.name` | Tên kết nối | Connection name | 连接名称 |
| `columns.type` | Loại database | Database type | 数据库类型 |
| `columns.endpoint` | Máy chủ và cổng | Host and port | 主机和端口 |
| `columns.databaseName` | Tên database | Database name | 数据库名称 |
| `columns.lastTest` | Kết quả kiểm tra gần nhất | Last test result | 最近一次测试结果 |
| `columns.testedAt` | Thời điểm kiểm tra | Tested at | 测试时间 |
| `columns.actions` | Thao tác | Actions | 操作 |
| `status.untested` | Chưa kiểm tra | Not tested | 未测试 |
| `status.testing` | Đang kiểm tra | Testing | 测试中 |
| `status.success` | Kiểm tra thành công | Test succeeded | 测试成功 |
| `status.failed` | Kiểm tra thất bại | Test failed | 测试失败 |
| `actions.test` | Kiểm tra kết nối {{name}} | Test connection {{name}} | 测试连接 {{name}} |
| `actions.edit` | Sửa {{name}} | Edit {{name}} | 编辑 {{name}} |
| `actions.delete` | Xóa {{name}} | Delete {{name}} | 删除 {{name}} |
| `form.createTitle` | Thêm kết nối | Add connection | 添加连接 |
| `form.editTitle` | Sửa kết nối | Edit connection | 编辑连接 |
| `form.description` | Cấu hình kết nối tới database bên ngoài của dự án. | Configure a connection to an external database for this project. | 配置该项目到外部数据库的连接。 |
| `form.name` | Tên kết nối | Connection name | 连接名称 |
| `form.type` | Loại database | Database type | 数据库类型 |
| `form.host` | Máy chủ (host) | Host | 主机 |
| `form.hostHint` | Tên máy hoặc địa chỉ IP, không kèm giao thức, cổng hay đường dẫn | Hostname or IP address, without protocol, port or path | 主机名或 IP 地址，不含协议、端口或路径 |
| `form.port` | Cổng | Port | 端口 |
| `form.databaseName` | Tên database | Database name | 数据库名称 |
| `form.username` | Username | Username | 用户名 |
| `form.usernameHint` | Chỉ hỗ trợ đăng nhập bằng username/password; chưa hỗ trợ Windows Integrated Authentication | Only username/password sign-in is supported; Windows Integrated Authentication is not supported yet | 仅支持用户名/密码登录，暂不支持 Windows 集成身份验证 |
| `form.password` | Mật khẩu | Password | 密码 |
| `form.passwordSaved` | Đã lưu mật khẩu | Password saved | 已保存密码 |
| `form.passwordSavedHint` | Để trống để giữ mật khẩu hiện tại. Chưa hỗ trợ đổi thành mật khẩu rỗng. | Leave empty to keep the current password. Changing to an empty password is not supported. | 留空则保留当前密码。暂不支持改为空密码。 |
| `form.showPassword` | Hiện mật khẩu | Show password | 显示密码 |
| `form.hidePassword` | Ẩn mật khẩu | Hide password | 隐藏密码 |
| `form.tls` | Sử dụng TLS | Use TLS | 使用 TLS |
| `form.tlsHint` | Mã hóa kết nối. Nếu máy chủ không hỗ trợ TLS, kiểm tra sẽ thất bại thay vì kết nối không mã hóa. | Encrypts the connection. If the server does not support TLS, the test fails instead of connecting unencrypted. | 加密连接。如果服务器不支持 TLS，测试将失败，而不会使用未加密连接。 |
| `form.tlsVerify` | Xác minh chứng chỉ máy chủ | Verify server certificate | 验证服务器证书 |
| `form.tlsVerifyHint` | Chỉ kết nối khi chứng chỉ hợp lệ và khớp với máy chủ. | Connect only when the certificate is valid and matches the server. | 仅在证书有效且与服务器匹配时连接。 |
| `form.tlsNoVerifyHint` | Chấp nhận chứng chỉ tự ký; kết nối vẫn được mã hóa nhưng không chống được giả mạo máy chủ. | Accepts self-signed certificates; the connection is still encrypted but does not protect against server impersonation. | 接受自签名证书；连接仍加密，但无法防止服务器被冒充。 |
| `form.advanced` | Cấu hình nâng cao | Advanced settings | 高级设置 |
| `form.connectTimeout` | Thời gian chờ kết nối (giây) | Connect timeout (seconds) | 连接超时（秒） |
| `form.connectTimeoutHint` | Thời gian chờ thiết lập kết nối (1–60 giây). Mỗi lần kiểm tra được thêm tối đa 5 giây cho truy vấn kiểm tra. | Time allowed to establish the connection (1–60 seconds). Each test allows up to 5 more seconds for the test query. | 建立连接的等待时间（1–60 秒）。每次测试另有最多 5 秒用于测试查询。 |
| `form.cancel` | Hủy | Cancel | 取消 |
| `form.test` | Test connection | Test connection | 测试连接 |
| `form.testing` | Đang kiểm tra… | Testing… | 正在测试… |
| `form.testSuccess` | Kết nối thành công ({{duration}} ms) | Connection succeeded ({{duration}} ms) | 连接成功（{{duration}} 毫秒） |
| `form.testFailedWithDuration` | {{message}} ({{duration}} ms) | {{message}} ({{duration}} ms) | {{message}}（{{duration}} 毫秒） |
| `form.testFailed` | Không thực hiện được lần kiểm tra | The test could not be run | 无法执行测试 |
| `form.save` | Lưu | Save | 保存 |
| `form.saveChanges` | Lưu thay đổi | Save changes | 保存更改 |
| `form.saving` | Đang lưu… | Saving… | 正在保存… |
| `form.discardConfirm` | Bỏ các thay đổi chưa lưu? | Discard unsaved changes? | 放弃未保存的更改？ |
| `delete.title` | Xóa kết nối | Delete connection | 删除连接 |
| `delete.description` | Xóa kết nối "{{name}}"? Thao tác không thể hoàn tác. | Delete connection "{{name}}"? This cannot be undone. | 删除连接"{{name}}"？此操作无法撤销。 |
| `delete.confirm` | Xóa | Delete | 删除 |
| `toast.created` | Đã thêm kết nối | Connection added | 已添加连接 |
| `toast.updated` | Đã lưu thay đổi | Changes saved | 已保存更改 |
| `toast.deleted` | Đã xóa kết nối | Connection deleted | 已删除连接 |
| `toast.testSucceeded` | {{name}}: kết nối thành công | {{name}}: connection succeeded | {{name}}：连接成功 |
| `toast.testFailed` | {{name}}: {{message}} | {{name}}: {{message}} | {{name}}：{{message}} |
| `validation.host` | Nhập tên máy hoặc địa chỉ IP, không kèm giao thức, cổng hay đường dẫn | Enter a hostname or IP address without protocol, port or path | 请输入主机名或 IP 地址，不含协议、端口或路径 |
| `testErrors.INVALID_CONFIG` | Cấu hình kết nối không hợp lệ | The connection settings are invalid | 连接配置无效 |
| `testErrors.AUTH_FAILED` | Sai username hoặc mật khẩu | Incorrect username or password | 用户名或密码错误 |
| `testErrors.CONNECTION_REFUSED` | Máy chủ từ chối kết nối (kiểm tra cổng và dịch vụ) | The server refused the connection (check the port and service) | 服务器拒绝连接（请检查端口和服务） |
| `testErrors.HOST_NOT_FOUND` | Không tìm thấy máy chủ | Host not found | 找不到主机 |
| `testErrors.CONNECT_TIMEOUT` | Hết thời gian chờ kết nối | The connection timed out | 连接超时 |
| `testErrors.DATABASE_NOT_FOUND` | Database không tồn tại hoặc không được phép truy cập | The database does not exist or access is not allowed | 数据库不存在或无权访问 |
| `testErrors.TLS_ERROR` | Lỗi TLS (chứng chỉ hoặc cấu hình mã hóa) | TLS error (certificate or encryption settings) | TLS 错误（证书或加密配置） |
| `testErrors.TEST_TIMEOUT` | Lần kiểm tra vượt quá thời gian cho phép | The test took longer than allowed | 测试超出允许的时间 |
| `testErrors.CONNECTION_FAILED` | Không kết nối được tới database | Could not connect to the database | 无法连接到数据库 |
| `errors.PROJECT_NOT_FOUND` | Không tìm thấy dự án | Project not found | 找不到项目 |
| `errors.DATABASE_CONNECTION_NOT_FOUND` | Kết nối không còn tồn tại | The connection no longer exists | 该连接已不存在 |
| `errors.DATABASE_CONNECTION_NAME_TAKEN` | Tên kết nối đã tồn tại trong dự án | A connection with this name already exists in the project | 项目中已存在同名连接 |
| `errors.DATABASE_CREDENTIALS_UNREADABLE` | Không đọc được mật khẩu đã lưu; hãy nhập lại mật khẩu và lưu | The saved password cannot be read; enter the password again and save | 无法读取已保存的密码，请重新输入密码并保存 |
| `errors.DATABASE_CREDENTIALS_KEY_MISSING` | Máy chủ chưa cấu hình khóa mã hóa cho kết nối database | The server has no encryption key configured for database connections | 服务器未配置数据库连接的加密密钥 |
| `errors.DATABASE_TEST_BUSY` | Đang có quá nhiều lần kiểm tra; thử lại sau ít phút | Too many tests are running; try again shortly | 正在进行的测试过多，请稍后重试 |
| `errors.forbidden` | Bạn không có quyền thực hiện thao tác này | You do not have permission to do this | 你没有执行此操作的权限 |
| `errors.rateLimited` | Bạn đã kiểm tra quá nhiều lần; thử lại sau một phút | Too many test requests; try again in a minute | 测试请求过多，请一分钟后重试 |

Các key trong bảng (trừ hai key `designer.sidebar.*` và `pagination.*`) nằm dưới `databaseConnections`. Dòng `backToProjects` chỉ để nhắc dùng key sẵn có, không tạo key mới. Nhãn badge dùng `status.*` ("Kiểm tra thành công"/"Kiểm tra thất bại", đúng chữ spec C.3); `form.testFailedWithDuration` dùng cho khối kết quả thất bại trong form với `message = t(databaseTestErrorKey(code))`.

## 7. Edge case

| Tình huống | Hành vi |
|---|---|
| Đổi project khi đang có test/mutation chạy | Screen remount theo `key={projectId}`; callback `mutate` không chạy; invalidate (nếu có) chỉ chạm key của project cũ; không có dữ liệu cũ hiển thị nhờ `placeholderData` chỉ giữ trong cùng project |
| Connection bị xóa khi đang test đã lưu | `updateMany` 0 dòng, trả kết quả test bình thường |
| Connection bị sửa khi đang test đã lưu | `configVersion` khác → không ghi kết quả (AC30) |
| Sửa form khi test trong form đang chạy | Kết quả về bị bỏ do fingerprint khác; nút Test vẫn khóa đến khi request xong |
| PATCH không đổi gì / chỉ đổi tên | Không tăng `configVersion`, giữ `lastTest*` |
| PATCH `tlsEnabled: false` khi `tlsVerifyCertificate` đang `false` | Lưu `tlsVerifyCertificate = true`; đó là thay đổi thực sự nên reset kết quả test |
| PATCH `password: null` / `""` | 400 |
| Hai request tạo cùng tên đồng thời | DB unique → một 201, một 409 |
| Tên gồm ký tự mở rộng khi NFKC vượt 150 | 400 từ service |
| Khóa bị đổi sau khi đã lưu connection | Test đã lưu → 409 `DATABASE_CREDENTIALS_UNREADABLE`; PATCH có password mới mã hóa lại bằng khóa hiện tại và chữa được |
| Khóa không có | list/detail/delete/PATCH không password: chạy; create, PATCH có password, mọi test: 503 |
| System ADMIN gọi project không tồn tại | list/create/draft test 404 `PROJECT_NOT_FOUND`; các route khác 404 `DATABASE_CONNECTION_NOT_FOUND` |
| Kết nối xong sau timeout | Adapter hủy socket từ bên trong (pg/mysql2: `once('connect')` + hủy `connection.stream` và socket gốc; tedious: abort signal của driver hủy socket ở mọi giai đoạn). Slot nhả khi `whenClosed()` resolve, tối đa `CLEANUP_TIMEOUT_MS` sau response |
| Timeout ở pha connect/query | `destroy()` đã chạy → `closeBounded` trả ngay (`isClosed()`), không chờ thêm 5 s, không log `cleanup-timeout` |
| `close()` nhẹ nhàng treo (sau test không timeout) | Sau 5 s `destroy()` cưỡng bức, log `warn` `cleanup-timeout`, request vẫn trả |
| MySQL, server nhận TCP nhưng không gửi handshake | `conn.destroy()` của mysql2 chỉ `end()`; adapter gọi `socket.destroy()` trực tiếp nên socket đóng ngay khi hết `connectTimeoutMs` |
| MySQL, host là IP, TLS bật + xác minh | Chỉ xác minh chuỗi CA, không kiểm IP trong SAN (giới hạn đã biết, mục 0.1) |
| `POST …/:connectionId/test` không body, không Content-Type | Controller chuyển `undefined` → `{}`; test cấu hình đã lưu, 200, ghi `lastTest*` |
| Quay lại designer từ trang Database | Về đúng màn hình đang sửa (`returnScreenId`); refresh trang Database → không còn state → màn hình khởi động |
| Server TLS tự ký, TLS bật + xác minh | `TLS_ERROR`; người dùng có thể tắt xác minh; không fallback plaintext |
| Server SQL Server bắt buộc mã hóa, TLS tắt | `EENCRYPT` → `TLS_ERROR` |
| Xóa dòng cuối của trang cuối | Trang lùi về trang cuối mới |
| Tìm kiếm có `%`/`_` | Cùng hành vi `contains` + `mode: insensitive` của tìm kiếm tag hiện có (`tag-list-query.ts`); không tự ghép SQL |
| Project bị xóa | Cascade xóa connection |

## 8. Bất biến và nơi enforce

| Bất biến | Lớp sở hữu | Lý do |
|---|---|---|
| Connection chỉ truy cập qua project của nó | Service (`where` luôn có `projectId`) | Guard chỉ biết `:projectId`, không biết connection |
| Quyền VIEW/ADMIN | `ProjectAccessGuard` qua decorator | Tái sử dụng, không kiểm quyền rời rạc |
| Tên duy nhất trong project | DB unique `(project_id, name_key)`; service dịch P2002 | Chỉ DB chống được race |
| Miền giá trị type/port/timeout/status | DTO (lỗi thân thiện) + CHECK DB (phòng thủ) | Dữ liệu ghi ngoài API cũng không vượt miền |
| Không trả bí mật | `PUBLIC_CONNECTION_SELECT` + `toResponse` liệt kê field | Hai lớp; spec test kiểm key |
| Kết quả test chỉ thuộc đúng phiên bản cấu hình | `configVersion` + `updateMany` có điều kiện | Nguyên tử ở DB |
| `tlsVerifyCertificate = true` khi TLS tắt | Service `resolveConfig` (mặc định trước, `normalizeTls` sau) cho create/draft/override, `normalizeTls` sau merge cho PATCH; FE mapper gửi cùng giá trị | Service là nguồn thật, FE chỉ để payload nhất quán |
| Password đã lưu không bị gửi với TLS do mặc định quyết định | DTO override bắt buộc `tlsEnabled`/`tlsVerifyCertificate`/`connectTimeoutMs`; service trộn override lên cấu hình đã lưu (`savedBaseOf`) | Contract BE không dựa vào việc FE luôn gửi đủ field (FR-E4, spec D.8) |
| Không để rò socket | Adapter (`destroy()` hủy mọi socket còn sống ở mỗi lần gọi + tự hủy socket hoàn tất muộn; `whenClosed()`) | Chỉ adapter biết driver tạo/thay socket lúc nào |
| Thời hạn test và cleanup có giới hạn | Test service (`withDeadline`, `closeBounded`, `releaseWhenClosed`, limiter) | Một nơi điều phối thời gian, độc lập driver |
| Password không ra ngoài bộ nhớ form | FE: form unmount, `gcTime: 0`, `reset()`, không storage | Spec D.7 |

## 9. Kiểm thử

### 9.1 Backend (Jest; Prisma, driver và adapter đều mock)

- `database-connections.service.spec.ts`: list (where/OR/order/skip/take, `{ items, total, offset, limit }`, `PROJECT_NOT_FOUND`); create (gọi encrypt với id được sinh, response không có `encryptedPassword|nameKey|configVersion|encryptionVersion|password`, P2002 → 409, nameKey NFKC/lower, tên quá dài sau chuẩn hóa → 400); update (chỉ tên → không increment, không reset; đổi host → increment + reset null; password mới → encrypt + reset; không password → không gọi encrypt; normalize TLS; P2025 → 404; mọi `where` có `projectId`); remove (count 0 → 404); testDraft (không gọi create/update); testSaved không override (decrypt, `updateMany` với `configVersion` đã đọc; count 0 không ném); override không password (dùng decrypt), override có password (không decrypt), override không gọi `updateMany`; row đã lưu `tlsEnabled: true` + override `tlsEnabled: true` không password → `tester.run` nhận `config.tlsEnabled === true` và password đã giải mã; cross-project → 404; thiếu khóa → 503 trước mọi truy vấn test.
- `database-credentials.service.spec.ts`: round-trip; hai lần encrypt cùng plaintext khác ciphertext; AAD khác project/connection → 409; ciphertext bị sửa một byte → 409; `encryptionVersion = 2` → 409; thiếu khóa → 503; không có khóa fallback.
- `database-connection-config.utils.spec.ts` (`resolveConfig`, round 3 finding 3): DTO omit cả ba field → `{ tlsEnabled: false, tlsVerifyCertificate: true, connectTimeoutMs: 10000 }`; `{ tlsVerifyCertificate: false }` với `tlsEnabled` omit → `tlsVerifyCertificate: true` (mặc định trước, normalize sau); `{ tlsEnabled: false, tlsVerifyCertificate: false }` → `true`; `{ tlsEnabled: true, tlsVerifyCertificate: false }` giữ `false`; với `base = savedBaseOf({ tlsEnabled: true, tlsVerifyCertificate: true, connectTimeoutMs: 20000 })` và object thiếu field (ép kiểu trong test) → lấy giá trị đã lưu, không lấy `SCHEMA_DEFAULTS`; `password` được giữ nguyên (không trim).
- `env.validation` spec: khóa hợp lệ chấp nhận; sai độ dài/ký tự → throw (message không chứa giá trị); rỗng → `undefined`.
- `database-connection-test.service.spec.ts` (fake timers, session giả cài đúng contract `isClosed/whenClosed`): thành công → `close` 1 lần, `destroy` sau cùng; connect reject → phân loại + cleanup; connect treo → sau `connectTimeoutMs` `CONNECT_TIMEOUT`, `destroy` được gọi, `close` **không** được gọi (vì `isClosed()`), response có trước `connectTimeoutMs + 100 ms` và **không** có log `cleanup-timeout` (finding 2); ping treo → `TEST_TIMEOUT`, cùng điều kiện; close treo sau test không timeout → trả sau 5 s, log `cleanup-timeout`, `destroy` được gọi; `createSession` ném → `INVALID_CONFIG`, không gọi `close`/`destroy`/`whenClosed`, và ngay sau khi `run` trả `limiter.activeCount() === 0` và `limiter.activeCount(projectId) === 0` (review round 2, finding 4); slot thứ 3 cùng project → 429 `DATABASE_TEST_BUSY`, slot thứ 9 toàn cục → 429; slot nhả khi `whenClosed()` resolve, hoặc sau `CLEANUP_TIMEOUT_MS` kèm warn `release-before-closed` nếu không resolve; log không chứa password (spy `Logger`). Test này **không** dùng để chứng minh late completion (session giả không có socket thật); việc đó thuộc test adapter bên dưới.
- `adapters/adapter-lifecycle.spec.ts` (không mock driver, không cần database thật; finding 1). Helper `startBlackholeServer({ acceptDelayMs? })` dựng `net.createServer` trên `127.0.0.1:0` nhận TCP nhưng không bao giờ gửi byte nào, đếm socket đang mở qua `connection`/`close`, và có `server.getConnections`. Với từng adapter (`postgres`, `mysql`, `sql-server`), chạy qua `DatabaseConnectionTestService.run` thật (limiter thật, timer thật, `connectTimeoutMs = 1000`, `CLEANUP_TIMEOUT_MS` giữ 5000):
  1. Server không bao giờ trả lời → kết quả `CONNECT_TIMEOUT`; trong ≤ `connectTimeoutMs + 1000 ms` số socket mở ở server về 0 (poll 50 ms); không có log `cleanup-timeout`; slot đã nhả (`limiter.activeCount() === 0`).
  2. `destroy()` gọi lặp hai lần và sau đó gọi `close()` → không ném, `close()` resolve ngay, số socket vẫn 0.
  3. Server đóng ngay khi nhận (`socket.destroy()`) → `CONNECTION_FAILED` (hoặc mã adapter phân loại), không treo.
  4. Cổng không có ai nghe (đóng server trước) → `CONNECTION_REFUSED`.
  Test chạy trong Jest bình thường (`pnpm test`), timeout mỗi case 10 s; Jest `--detectOpenHandles` không báo handle mở sau suite. Bỏ tham số `acceptDelayMs` khỏi helper: TCP handshake do kernel hoàn tất qua backlog nên trì hoãn `accept` không tạo được "kết nối hoàn tất muộn".
- Late completion ở mức protocol (kết nối/handshake xong **sau** `destroy()`) không tái tạo được nếu không có server DB thật, nên kiểm bằng spec adapter bán-mock: `pg`/`mysql2` được mock sao cho client giả giữ một `net.Socket` **thật** nối tới blackhole server làm `connection.stream`/`stream`; test gọi `session.destroy()`, sau đó cho client giả phát `'connect'` (và với mysql2, thay `stream` bằng một socket thật thứ hai trước khi phát, mô phỏng `startTLS` đổi stream) → assert mọi socket thật đã `destroyed` và server đếm 0. Với tedious, late completion do driver xử lý (mục 4.5, đã kiểm source); case 1 ở trên với adapter tedious thật bao phủ giai đoạn (d) (TCP đã nối, prelogin chưa có phản hồi). Giai đoạn DNS/TCP-đang-chờ của tedious không có test tự động (cần mạng không định tuyến được); ghi trong báo cáo bàn giao là đã xác minh bằng đọc source.
- `src/modules/database-connections/database-connections.controller.http.spec.ts` (khớp `testRegex` `.spec.ts` nên chạy trong `pnpm test`, không cần DB; Nest `Test.createTestingModule` chỉ với controller + service giả, `app.setGlobalPrefix('api')`, `app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))` giống `main.ts`, guard JWT/project override bằng guard giả gắn `req.user`; `supertest` 7 đã có trong devDependencies): `POST /api/projects/:p/database-connections/:c/test` **không body, không Content-Type** với guard và service giả → 200, service nhận `dto` là `{}` (finding 3); body `{}` → như trên; body `{ override: {...} }` hợp lệ → service nhận override; field lạ → 400; `connectTimeoutMs: 1500` → 400 (`@IsDivisibleBy`). `userId` truyền xuống service đúng `@CurrentUser` (finding 6).
- `database-error-classifier.spec.ts`: duyệt `cause`/`originalError`/`AggregateError`, chống vòng lặp, độ ưu tiên, fallback message chỉ khi không có code (chỉ còn mục pg "does not support SSL"); `serverErrorNumbers` được chép vào `ErrorLike`. SQL Server `ELOGIN`: `[4060, 18456]` → `DATABASE_NOT_FOUND`; `[18456, 4060]` → `DATABASE_NOT_FOUND`; `[18456]` → `AUTH_FAILED`; `[]` và thiếu field → `AUTH_FAILED`; `[50000]` → `CONNECTION_FAILED`. MySQL `1044`/`ER_DBACCESS_DENIED_ERROR` → `DATABASE_NOT_FOUND`, `1045` → `AUTH_FAILED`.
- `test-concurrency-limiter.spec.ts`: `activeCount()` / `activeCount(projectId)` sau acquire/release; `release` gọi hai lần chỉ trừ một; project chưa từng acquire → 0.
- Spec mỗi adapter (`jest.mock('pg' | 'mysql2' | 'tedious')`): option driver đúng cho TLS tắt/bật/không xác minh (pg `ssl: false` | `{ rejectUnauthorized }`; mysql2 không có `ssl` | `{ rejectUnauthorized }`, `flags: ['-LOCAL_FILES']`; tedious `encrypt`, `trustServerCertificate`, `maxRetriesOnTransientErrors: 0`); timeout dự phòng = `connectTimeoutMs + 1000`; mysql2 `ssl.verifyIdentity` = `true` với hostname, `false` với IPv4/IPv6; `destroy` gọi `socket.destroy()` (không chỉ `conn.destroy()`/`end()`) trên cả stream hiện tại và socket gốc, gọi lặp vẫn hủy lại; `close()` sau `destroy()` resolve ngay và không gọi `end`/`close` của driver; tedious `close()` đăng ký `once('end')` trước khi gọi `connection.close()`; listener `'error'` được gắn; tedious `whenClosed()` trạng thái dính (round 3, finding 1): mock `Connection` (EventEmitter) có `socket` là `PassThrough`/EventEmitter giả với getter `closed`; (a) gán `socket`, phát `'end'` và socket `'close'` (đặt `closed = true`) **trước** khi gọi `whenClosed()` → `whenClosed()` resolve trong cùng tick (kiểm bằng `await Promise.race([session.whenClosed().then(() => 'closed'), Promise.resolve().then(() => 'pending')])` sau một vòng microtask, kỳ vọng `'closed'`), và chạy qua `DatabaseConnectionTestService.run` với fake timers + connect reject `ELOGIN` có `'end'`/`'close'` phát trước `releaseWhenClosed` → slot nhả không cần tiến timer `CLEANUP_TIMEOUT_MS`, spy `Logger.warn` không có `reason: 'release-before-closed'`; (b) chưa từng có socket, `'end'` đã phát → resolve ngay; (c) socket còn mở, `'end'` đã phát → pending, sau đó phát `'close'` → resolve; (d) socket đã đóng nhưng `'end'` chưa phát → pending đến khi `'end'`; mapping mã lỗi theo bảng 4.6. Riêng tedious: mock phát `errorMessage` `{ number: 4060 }` rồi `{ number: 18456 }` trước khi gọi callback `connect` với `{ code: 'ELOGIN' }` → lỗi reject có `code: 'ELOGIN'`, `serverErrorNumbers: [4060, 18456]`, `cause` là lỗi gốc, message không chứa host/username; kết quả `run` là `DATABASE_NOT_FOUND`.
- `database-host.spec.ts` + `dto-validation.spec.ts` (`new ValidationPipe({ whitelist, forbidNonWhitelisted, transform }).transform(body, { type: 'body', metatype })`): fixture 3.3; port 0/65536/1.5/"5432"; type lạ; thiếu field; `password: ""`; PATCH `null` cho **từng** field của `UpdateDatabaseConnectionDto` → 400; `null` cho `tlsEnabled`/`tlsVerifyCertificate`/`connectTimeoutMs` ở Create, Draft test và override → 400; `SavedDatabaseConnectionTestDto` có override **thiếu** lần lượt `tlsEnabled`, `tlsVerifyCertificate`, `connectTimeoutMs` (ba case riêng, các field khác hợp lệ) → 400, lỗi nằm ở đúng property `override.<field>`; override đủ tám field và không có `password` → hợp lệ, `password` giữ `undefined`; override `password: ""` → 400; omit ba field đó ở Create/Draft → hợp lệ và DTO sau transform giữ `undefined` (mặc định do service áp, có test service riêng: create không gửi ba field → lưu `false`/`true`/`10000`); field lạ; `limit=101`; timeout 999/60001/1500 (400) và 1000/60000 (hợp lệ); trim name/host.
- `database-connections.controller.spec.ts`: đọc metadata `PROJECT_ACCESS_KEY` từng handler (VIEW cho list/detail, ADMIN cho phần còn lại), `HttpCode(200)` cho hai route test, có throttler guard.
- Tùy chọn (không chạy mặc định): `adapters.integration.spec.ts` chỉ chạy khi có `DATABASE_CONNECTIONS_IT_POSTGRES_HOST`… để thử với server thật. Có thể dùng PostgreSQL của `docker compose` local (chỉ `SELECT 1`) nếu người triển khai đã xác nhận đó là DB local. MySQL/SQL Server thật không có trong môi trường: báo rõ "chưa xác minh với server thật" (AC41).

### 9.2 Frontend (Vitest + Testing Library, `vi.mock('../services')`)

- `database-connection.mapper.test.ts`: create (trim, password giữ khoảng trắng, ms), update bỏ key `password` khi rỗng, TLS tắt → `tlsVerifyCertificate: true`, override có/không password, `toFormValues` luôn `password: ''`.
- `database-host.utils.test.ts`: cùng fixture với BE.
- `database-connection.schema.test.ts`: tên rỗng/151 ký tự, port, timeout 0/61, password create bắt buộc / edit được rỗng.
- `database-connection.utils.test.ts`: `nextPortForType` (5432→3306; 6000 giữ; NaN → mặc định), `toServerPagination`, fingerprint không đổi khi đổi tên.
- `useDatabaseConnectionMutations.test.tsx`: invalidate đúng `lists(projectId)`, không chạm key project khác (seed cache hai project), test override không invalidate.
- `DatabaseConnectionFormDialog.test.tsx` (`deferred`): port mặc định & đổi type; hint `hasPassword`; PATCH không có key `password`; pending/success/failure Test; nút Test khóa khi pending (một request); sửa host khi đang test → kết quả về không hiển thị; test trả lỗi HTTP (503) → alert hiển thị, sau đó sửa host → alert biến mất, sửa lại host như cũ → alert hiện lại (cùng fingerprint), đổi tên → alert vẫn còn; lỗi test/lưu không xóa giá trị; 409 tên → lỗi ở field name; dirty close gọi `window.confirm`, sạch đóng ngay; mở lại form password trống.
- `DatabaseConnectionsView.test.tsx`: loading/empty (nút thêm chỉ với ADMIN)/empty-search/error + retry; VIEW không thấy nút ghi; badge "Chưa kiểm tra"/"Đang kiểm tra"; đổi search về trang 1.
- `ProjectNavRail.test.tsx` + test trong `DesignerProjectSidebar`: mục Database đứng ngay sau Truyền thông, bấm gọi điều hướng `paths.projectDatabase` với state `{ returnScreenId, returnProjectId }`; `project-nav.utils.test.ts`: chỉ nhận ba intent hợp lệ; `readReturnScreenId` chỉ trả khi `returnProjectId` khớp và là UUID; trang Database bấm mục tab/dialog điều hướng `paths.designer(returnScreenId)` khi có state, `paths.project(projectId)` khi không.
- `useOpenProjectDesigner.test.tsx` (round 3, finding 5; `renderHookWithProviders` trong `MemoryRouter` với `initialEntries=[{ pathname: paths.project(p), state: { projectPanel: 'tags' } }]`, mock `useNavigate`, `useProject`, `useProjectScreens`, `useCreateScreen`): (a) project không có màn hình → `createScreen` resolve `{ id: s }` → `navigate` được gọi với `(paths.designer(s), { replace: true, state: { projectPanel: 'tags' } })`; (b) có màn hình khởi động → `navigate(paths.designer(startup.id), { replace: true, state: { projectPanel: 'tags' } })`; (c) state lạ (`{ projectPanel: 'database' }`) hoặc không có state → `state: undefined` ở cả hai nhánh; (d) `createScreen` reject → không điều hướng, trả `error`.
- `i18n-database-connections.test.ts`: quy tắc ở 6.5 (không rỗng, không `'…'`; `zh` khác `vi` ở mọi key; `en` khác `vi` ngoài `ALLOW_SAME_AS_VI`; miễn trừ giá trị chỉ gồm placeholder/dấu câu; chuỗi vi bắt buộc nguyên văn).
- Test grep đơn giản trong spec form: sau khi gõ password và đóng form, `localStorage`/`sessionStorage` không chứa giá trị đó.

### 9.3 Lệnh kiểm tra bàn giao

- `designer-server/`: `pnpm prisma:generate`, `pnpm build`, `pnpm test`. Không chạy `prisma:deploy`/`migrate`/`seed`.
- `designer-web/`: `npm run validate`, `npm test`, `npm run build`.
- Kiểm thủ công nếu có dev server: rail ở theme sáng/tối, collapse, breakpoint 900px/600px; truy cập trực tiếp URL khi chưa đăng nhập.

## 10. Out of scope (nhắc lại)

SQL editor, datasets, widget binding, browse schema, preview dữ liệu, polling/scheduler, pool runtime, Start/Stop, mọi thay đổi OPC UA/`datasources`; Windows/Azure AD/Kerberos auth; SQL Server named instance; upload CA/client certificate; đổi password thành rỗng; allowlist host; xoay vòng khóa; giới hạn đồng thời nhiều instance; đưa connection vào export/import/publish project (bảng mới không được các luồng đó đọc, nên không bị ảnh hưởng); đổi icon mục "Biến".

## 11. Phản hồi review

Round 1 — nguồn: `design-review.md` / `design-review.json` round 1 (CHANGES_REQUESTED). Tất cả finding đều được xử lý; không có mục nào backlog hay bỏ qua.

| # | Mức | Xử lý | Vị trí |
|---|---|---|---|
| 1 | HIGH | **Đã xử lý.** Contract `destroy()` viết lại: mỗi lần gọi hủy mọi tài nguyên còn sống, adapter tự hủy socket hoàn tất muộn; thêm `isClosed()`/`whenClosed()`. Bỏ nhánh "destroy lần hai" trong `withDeadline`. Đối chiếu source phiên bản pin: pg (socket tạo trong constructor, TLS thay `stream` → hủy cả stream hiện tại và socket gốc); **mysql2 `destroy()` chỉ là `stream.end()`** → adapter gọi `socket.destroy()` trực tiếp (lỗi rò socket mà bản đầu sẽ mắc phải); tedious 20.3.3 dùng `AbortController` trong `close()` và hủy socket ở mọi giai đoạn DNS/TCP/prelogin/login (đã kiểm `connector.js`, `initialiseConnection`), nên không còn giới hạn chưa xác minh. Thêm `adapter-lifecycle.spec.ts` dùng adapter thật + blackhole `net.Server` đếm socket, và spec bán-mock với socket thật cho late completion của pg/mysql2. | 4.4, 4.5, 7, 8, 9.1 |
| 2 | MEDIUM | **Đã xử lý.** `closeBounded` bỏ qua `close()` khi `isClosed()`; mọi `close()` resolve ngay khi aborted/ended; tedious đăng ký `once('end')` trước `close()`; mysql2 chưa handshake thì destroy thay vì Quit. Test: response timeout đến trước `connectTimeoutMs + 100 ms`, không log `cleanup-timeout`. | 4.4, 4.5, 9.1 |
| 3 | MEDIUM | **Đã xử lý.** Controller nhận `SavedDatabaseConnectionTestDto \| undefined`, pipe tham số với `expectedType`, gọi service với `dto ?? {}`. Thêm `database-connections.controller.http.spec.ts` (supertest, không body/không Content-Type → 200). | 3.1, 3.2, 9.1 |
| 4 | NIT | **Đã xử lý.** Designer truyền `{ returnScreenId, returnProjectId }` khi mở Database; trang Database quay về `paths.designer(returnScreenId)` khi state hợp lệ và cùng project, ngược lại `paths.project`. | 6.2, 7, 9.2 |
| 5 | NIT | **Đã xử lý.** `@IsDivisibleBy(1000)` trong DTO, Swagger ghi "whole seconds", CHECK DB thêm `% 1000 = 0`; mapper FE chia thẳng, làm tròn chỉ còn là phòng thủ. | 2.2, 3.2, 5.4 |
| 6 | NIT | **Đã xử lý.** Controller dùng `@CurrentUser() user: AuthUser`, truyền `user.id` vào `testDraft(projectId, dto, userId)` / `testSaved(projectId, connectionId, dto, userId)`. | 3.1, 4.1 |
| 7 | NIT | **Đã xử lý.** Slot nhả qua `releaseWhenClosed` (chờ `whenClosed()`, tối đa `CLEANUP_TIMEOUT_MS`, warn nếu quá hạn); câu khẳng định được sửa thành bất biến chính xác. | 4.4 |
| 8 | NIT | **Đã xử lý.** Bảng i18n đầy đủ vi/en/zh cho mọi key, quy tắc chuỗi vi nguyên văn theo spec, test tự động chặn placeholder/chưa dịch. Nhãn badge đổi thành "Kiểm tra thành công"/"Kiểm tra thất bại" theo đúng chữ spec C.3. | 6.3, 6.4, 6.5, 9.2 |
| 9 | NIT | **Giữ 503** cho test nháp và override có password khi thiếu khóa; lý do ghi ở 0.1. | 0.1, 4.1 |

### 11.1 Review round 2

Nguồn: `design-review.md` / `design-review.json` round 2 (CHANGES_REQUESTED, 0 HIGH, 2 MEDIUM, 6 NIT). Tất cả finding được xử lý; không backlog, không bỏ qua.

| # | Mức | Xử lý | Vị trí |
|---|---|---|---|
| 1 | MEDIUM | **Đã xử lý.** Session tedious thu mọi `token.number` vào `serverErrorNumbers` (không còn `lastServerErrorNumber` last-wins); `connect()` reject bằng lỗi bọc `{ code, serverErrorNumbers, cause }` với message cố định; `ErrorLike` thêm `serverErrorNumbers`. Thứ tự `ELOGIN`: 4060 → `DATABASE_NOT_FOUND`; 18456/18452/18486/18487/18488 → `AUTH_FAILED`; không số → `AUTH_FAILED`; số khác → `CONNECTION_FAILED`. Test `[4060,18456]`, `[18456,4060]`, `[18456]`, `[]`, `[50000]` và test adapter tedious phát hai `errorMessage`. | 4.5, 4.6, 9.1 |
| 2 | MEDIUM | **Đã xử lý.** Allowlist tường minh `ALLOW_SAME_AS_VI = ['title', 'form.username', 'form.test', 'form.testFailedWithDuration', 'toast.testFailed']` chỉ cho `en`; `zh` phải khác `vi` ở mọi key; miễn trừ giá trị chỉ gồm placeholder/dấu câu. Đã đối chiếu bảng 6.5: đúng năm key này trùng `en`=`vi` trong `databaseConnections`, không key nào trùng `zh`=`vi`. | 6.5, 9.2 |
| 3 | NIT | **Đã xử lý.** Bỏ fallback `'Connection terminated due to connection timeout'`; chỉ giữ `'The server does not support SSL connections'` → `TLS_ERROR`. | 4.6 |
| 4 | NIT | **Đã xử lý.** `createSession` ném → `session` undefined → `release()` ngay, bỏ qua `closeBounded`/`releaseWhenClosed`; test `INVALID_CONFIG` + `activeCount() === 0`. | 4.4, 9.1 |
| 5 | NIT | **Đã xử lý.** Thêm `activeCount(projectId?: string): number` vào `TestConcurrencyLimiter` và test riêng cho limiter. | 4.4, 9.1 |
| 6 | NIT | **Đã xử lý.** Một state `{ fingerprint, result?, error? }`; result và lỗi HTTP chỉ render khi fingerprint khớp; thêm test lỗi HTTP biến mất khi sửa host. | 6.4, 9.2 |
| 7 | NIT | **Đã xử lý.** Ba field optional của base DTO dùng `@ValidateIf(v !== undefined)` (`null` → 400); mặc định chỉ áp ở service bằng `?? DEFAULT_*`; `UpdateDatabaseConnectionDto` là class độc lập (không `extends`/`PartialType`); test `null` cho từng field. | 3.2, 9.1 |
| 8 | NIT | **Đã xử lý.** MySQL 1044 → `DATABASE_NOT_FOUND`; 1045 giữ `AUTH_FAILED`. | 4.6, 9.1 |

### 11.2 Review round 3

Nguồn: `design-review.md` / `design-review.json` round 3 (CHANGES_REQUESTED, 0 HIGH, 2 MEDIUM, 3 NIT). Tất cả finding được xử lý; không backlog, không bỏ qua.

| # | Mức | Xử lý | Vị trí |
|---|---|---|---|
| 1 | MEDIUM | **Đã xử lý.** Session tedious có trạng thái đóng dính: `endEmitted` (listener `once('end')` gắn trong `createSession`, trước `connect()`) và `socketClosed` (`trackSocket()` kiểm `socket.closed` trước khi gắn `once('close')`, gọi ở callback connect, listener `'end'`, `destroy()`, `close()`, `whenClosed()`). `maybeMarkClosed()` = `endEmitted && (!connection.socket \|\| socketClosed)`. `whenClosed()` = `trackSocket(); maybeMarkClosed(); return closedPromise`, nên resolve ngay khi `'end'`/`'close'` đã phát trước lời gọi. Bỏ mô tả cũ "gắn listener sau khi connect thành công" và `markClosedSoon`. Ghi rõ pg/mysql2 đã thỏa quy tắc vì `rawSocket.once('close')` gắn trong `createSession`. Contract "`whenClosed()` gọi muộn phải resolve ngay" ghi ở `releaseWhenClosed`. Test tedious mock: `'end'` + socket `'close'` phát trước `whenClosed()` → resolve trong cùng tick; qua `run` với `ELOGIN` → slot nhả không cần tiến `CLEANUP_TIMEOUT_MS`, không warn `release-before-closed`; thêm ba case biên (chưa có socket, socket còn mở, `'end'` chưa phát). | 4.4, 4.5, 9.1 |
| 2 | MEDIUM | **Đã xử lý.** Thêm `RequiredConnectionConfigDto` độc lập: `tlsEnabled`/`tlsVerifyCertificate` `@IsBoolean()`, `connectTimeoutMs` `@IsInt() @Min(1000) @Max(60000) @IsDivisibleBy(1000)`, không `@ValidateIf`; `DatabaseConnectionTestOverrideDto extends RequiredConnectionConfigDto` + `password?`. Thiếu field → 400. Create/Draft giữ optional + mặc định. Service trộn override lên cấu hình đã lưu (`resolveConfig(override, password, savedBaseOf(row))`), không bao giờ lên mặc định schema. Swagger example override ghi đủ tám field, description "All override connection fields are required except password". Test DTO: override thiếu từng field trong ba field → 400; test service: row TLS bật + override TLS bật không password → `config.tlsEnabled === true`. FE mapper ghi rõ luôn gửi đủ tám field. Thêm dòng bất biến ở mục 8. | 3.2, 4.1, 5.4, 8, 9.1 |
| 3 | NIT | **Đã xử lý.** Một helper thuần `resolveConfig(dto, password, base = SCHEMA_DEFAULTS)` (file `database-connection-config.utils.ts`): điền mặc định trước, `normalizeTls` sau. Dùng cho create, draft (`resolveConfig(dto, dto.password)`) và override (§4.1 bước 3: `config = resolveConfig(override, password, savedBaseOf(row))`); bỏ mọi chỗ gọi `toResolved`/`normalizeTls(override)`. PATCH vẫn `normalizeTls` sau merge. Test riêng `database-connection-config.utils.spec.ts`, gồm `{ tlsVerifyCertificate: false }` với `tlsEnabled` omit → `true`. | 1.1, 3.2, 4.1, 8, 9.1 |
| 4 | NIT | **Đã xử lý.** Đoạn đầu ghi "bản sửa lần 3", round 1 ở 11, round 2 ở 11.1, round 3 ở 11.2. | đầu file |
| 5 | NIT | **Đã xử lý.** `useOpenProjectDesigner` thêm `useLocation`, đọc `readProjectPanelIntent(location.state)` một lần vào `useRef` khi mount, truyền `state: designerState` ở **cả hai** `navigate(paths.designer(...))` (màn hình khởi động sẵn có và `createScreen().then(...)`). Thêm `useOpenProjectDesigner.test.tsx` cho nhánh tạo màn hình, nhánh màn hình sẵn có, state lạ và `createScreen` lỗi. | 1.3, 6.2, 9.2 |

Phát hiện thêm khi đối chiếu driver (round 1, không có trong review): mysql2 không kiểm tên máy nếu thiếu `verifyIdentity`, và với host là IP thì `verifyIdentity` luôn lỗi (Node kiểm với `'localhost'`, đã thử thực tế). Quyết định: `verifyIdentity = tlsVerifyCertificate && !isIP(host)`, ghi là giới hạn đã biết (0.1, 4.5, 7).

