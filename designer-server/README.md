# FineDesign Server

Backend NestJS 11 + TypeScript 5.9 + Prisma 6 + PostgreSQL. Cung cấp API designer, runtime công khai và SQLite riêng theo dự án, OPC UA, Modbus TCP (đọc/ghi), biến nội bộ, WebSocket, screen document, component library, cảnh báo/historian/audit log, kết nối database ngoài, trợ lý Designer, endpoint MCP và worker build release.

## Chạy local

Chạy trong `designer-server/`, dùng pnpm:

```bash
pnpm install
cp .env.example .env
```

Đặt DATABASE_URL trỏ đúng database local và thay JWT_SECRET bằng chuỗi ngẫu nhiên tối thiểu 32 ký tự. Sau khi kiểm tra đích kết nối:

```bash
docker compose up -d postgres
pnpm prisma:generate
pnpm prisma:deploy
pnpm start:dev
```

Compose dùng PostgreSQL 17, cổng 5432. Giá trị tag live nằm trong bộ nhớ của server (một instance, đọc lại sau khi khởi động lại); giá trị biến nội bộ nằm trong bảng `internal_variable_values`. Seed demo là bước riêng `pnpm prisma:seed`; có ghi lại tài khoản/dữ liệu mẫu, không phải bước nâng cấp database có dữ liệu.

Demo từ `prisma/seed.ts`: `admin` / `1234`, `engineer` / `1234`, `operator` / `Operator@123`. Chỉ dùng dữ liệu này trong local/demo.

API mặc định `http://localhost:3000/api`. `/api/health` là liveness đơn giản, không chứng minh PostgreSQL hay OPC UA hoạt động. `/api/health/ready` là readiness: trả 503 nếu PostgreSQL không trả lời trong 2 giây. `/api/health/ai` báo trạng thái AI gateway. Swagger `/api/docs` chỉ được đăng ký ngoài production.

## Kiến trúc request

```text
main.ts → /api + CORS + cookie parser + ValidationPipe + exception filter
  → JwtAuthGuard → RolesGuard → PermissionsGuard → ProjectAccessGuard
  → controller/DTO → service → Prisma/PostgreSQL hoặc adapter dịch vụ
```

Bốn guard được đăng ký toàn cục trong `src/app.module.ts`; endpoint runtime đã publish là public. DTO dùng whitelist, forbidNonWhitelisted, transform. Body JSON mặc định 2 MB; một số route được khai báo regex riêng ở `main.ts` dùng 8 MB, không áp dụng cho mọi endpoint.

| Module                                   | Trách nhiệm                                                                        |
| ---------------------------------------- | ---------------------------------------------------------------------------------- |
| auth, users, access-control              | Tài khoản designer, phiên, role và permission                                      |
| projects, project-members, screens       | Dự án, thành viên, thiết kế, code/symbol/localization qua các controller liên quan |
| hmi                                      | ScreenDocument, component version, asset, release snapshot                         |
| release-packages                         | Build, file runtime, export ZIP và import                                          |
| runtime                                  | Runtime công khai theo release, API vận hành và admin runtime-data |
| runtime-store                            | SQLite riêng mỗi dự án: tạo lười, không bảng mặc định, giữ dữ liệu legacy |
| datasources, tags                        | Kết nối OPC UA/Modbus TCP, biến nội bộ (`/projects/:projectId/variables`), tag của dự án và realtime |
| monitoring                               | Cảnh báo theo tag, historian, ack, retention (`MONITORING_ENABLED`, `*_RETENTION_DAYS`) |
| audit                                    | Nhật ký audit (`/api/audit-logs`, `/api/projects/:projectId/audit-logs`)            |
| event-handlers                           | Event handler cấp dự án (`/api/projects/:projectId/event-handlers`)                 |
| database-connections                     | Cấu hình/test database ngoài theo project, schema và truy vấn SELECT cho DATA_TABLE |
| designer-agent                           | Hội thoại, hàng đợi chat job, AI gateway, validate/apply proposal                   |
| mcp                                      | Endpoint MCP `/api/mcp` và personal access token `/api/access-tokens` ([MCP](../docs/mcp.md)) |
| widget-definitions                       | Catalog widget `/api/widget-definitions`                                            |
| widgets                                  | Đọc projection; các API ghi rời trả 410                                            |

Tra cứu contract cụ thể tại controller + DTO + service và Swagger. [HMI architecture](../docs/hmi-architecture.md) phân biệt API `/design` đang dùng ở frontend với API `/document`.

## Authentication và quyền

Access token designer là JWT (mặc định 15 phút). Refresh token ngẫu nhiên nằm trong cookie HttpOnly, database lưu hash SHA-256. Refresh quay vòng token; tái sử dụng token đã dùng thu hồi session. Logout thu hồi session.

Role hệ thống là bảng `roles` + `permissions` + `role_permissions`; quyền Designer trên dự án là VIEW/EDIT/ADMIN. Runtime đã publish không có tài khoản/role/token và không lọc màn hình/widget theo role. SQLite `<RUNTIME_DATA_DIR>/<projectId>/runtime.db` tạo lười, bật WAL và không bảng mặc định (version 2); version 1 giữ bảng và dữ liệu legacy. `/projects/:projectId/runtime-data` vẫn yêu cầu Designer project ADMIN, đọc mọi bảng thực và hỗ trợ backup `VACUUM INTO` (giữ 10). API runtime vẫn kiểm tra release active, project, giới hạn ghi/rate limit và trạng thái RUNNING cho ghi thiết bị.

## Cấu hình

Nguồn: [.env.example](.env.example), [env.validation.ts](src/config/env.validation.ts) và service sử dụng biến. Giá trị dưới đây là fallback của validator hoặc ghi chú từ file mẫu; không phải cấu hình production đề xuất.

| Biến                                                     | Mặc định / ý nghĩa                                                                              |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                           | Bắt buộc; PostgreSQL của app                                                                    |
| `JWT_SECRET`                                             | Bắt buộc, ít nhất 32 ký tự                                                                      |
| `JWT_EXPIRES_IN`                                         | `15m`                                                                                           |
| `REFRESH_TOKEN_TTL_DAYS`, `REFRESH_COOKIE_NAME`          | `7`, `fine_refresh_token`                                                                       |
| `SESSION_TOKEN_TTL_HOURS`                                | `12` (phiên không tick "Ghi nhớ đăng nhập")                                                     |
| `PORT`, `NODE_ENV`                                       | PORT 3000; NODE_ENV quyết định nhiều fallback và Swagger                                        |
| `CORS_ORIGINS`                                           | `http://localhost:5173`, phân cách bằng dấu phẩy                                                |
| `COOKIE_SAME_SITE`, `COOKIE_SECURE`                      | `lax`; secure mặc định true ở production, false ngoài production                                |
| `TRUST_PROXY`                                            | `0`, số proxy hops 0–10                                                                         |
| `UPLOAD_DIR`                                             | `uploads`, được phục vụ qua `/uploads/`                                                         |
| `OPC_UA_ALLOWED_HOSTS`                                   | Fallback local `localhost,127.0.0.1,::1`; production bắt buộc không rỗng. File mẫu đang đặt `*` |
| `OPC_UA_SUBSCRIPTIONS_ENABLED`                           | `true`; false dùng polling                                                                      |
| `MODBUS_ALLOWED_HOSTS`                                   | Fallback local `127.0.0.1`; production bắt buộc. IPv4, CIDR hoặc `*`. File mẫu đặt `*`          |
| `MQTT_ALLOWED_HOSTS`                                     | Fallback local `localhost,127.0.0.1,::1`; production rỗng = không broker nào. Hostname/IP hoặc `*` |
| `OPC_UA_SIMULATOR_ENABLED`                               | true ngoài production, false ở production                                                       |
| `OPC_UA_SIMULATOR_HOST`, `OPC_UA_SIMULATOR_PORT`         | `127.0.0.1`, `4840`                                                                             |
| `OPC_UA_SIMULATOR_RESOURCE_PATH`                         | `/UA/FineSimulator`                                                                             |
| `AI_BASE_URL`, `AI_TIMEOUT_MS`                           | `http://127.0.0.1:20128/v1`, `120000`                                                           |
| `AI_API_KEY`, `AI_API_KEY_FILE`, `AI_MODEL`              | Credential/model gateway, chỉ ở backend. Không đặt key thì ngoài production, với `AI_BASE_URL` local, server tự đọc `.local/9router-api-key` |
| `AI_REASONING_EFFORT`                                    | Rỗng (mặc định của model) hoặc `none`/`minimal`/`low`/`medium`/`high`                           |
| `AI_AGENT_LOOP`                                          | `true`; vòng gọi công cụ của Trợ lý                                                             |
| `AI_ROUTER_PASSWORD`, `AI_ROUTER_PASSWORD_FILE`          | Rỗng; dùng để đọc hạn mức 9Router (`/usage`)                                                     |
| `MCP_ENABLED`                                            | `true`; false thì `/api/mcp` trả 404                                                            |
| `ALLOW_REGISTRATION`                                     | Tự đăng ký tài khoản designer; `true` ngoài production, `false` ở production                    |
| `LOGIN_MAX_FAILURES`                                     | `5` (1–100) lần đăng nhập sai trong 15 phút trước khi tạm khóa                                  |
| `MONITORING_ENABLED`                                     | `true`; cảnh báo và historian khi dự án RUNNING                                                 |
| `HISTORY_RETENTION_DAYS`, `ALARM_RETENTION_DAYS`, `AUDIT_RETENTION_DAYS` | `90`, `365`, `365` (1–3650)                                                     |
| `AI_VISION_MODELS`                                       | Pattern model hỗ trợ ảnh, phân cách dấu phẩy; rỗng dùng danh sách mặc định                      |
| `DATABASE_CONNECTIONS_ENCRYPTION_KEY`                    | Base64 của đúng 32 byte; thiếu key thì không thể tạo/test kết nối database                      |
| `RELEASE_STORAGE_DIR`, `RELEASE_WORK_DIR`                | `storage/releases`, `storage/work`                                                              |
| `RUNTIME_TEMPLATE_DIR`                                   | `../designer-web/dist-runtime`                                                                  |
| `RELEASE_WORKER_ENABLED`, `RELEASE_BUILD_CONCURRENCY`    | `true`, `1` (1–4)                                                                               |
| `RELEASE_BUILD_TIMEOUT_MS`, `RELEASE_BUILD_MAX_ATTEMPTS` | `120000`, `2`                                                                                   |
| `PROJECT_IMPORT_MAX_FILES`                               | `5000`                                                                                          |

Production không cho wildcard CORS; production hoặc SameSite=None yêu cầu Secure cookie. HTTPS và proxy cần được cấu hình tương ứng. Giữ ổn định khóa mã hóa database connections; mất/đổi key khiến mật khẩu đã lưu không đọc được.

## Live data và simulator

OPC UA subscriptions/Modbus polling đẩy thay đổi qua collector/cache → `/api/tag-values/ws`; browser OPC UA dùng `/api/datasource-nodes/ws`; cộng tác màn hình dùng `/api/screens/collaboration/ws`. Datasource thuộc project (`/api/projects/:projectId/datasources`, giá trị tag tại `/api/projects/:projectId/tag-values`); migration 028 thêm mapping ID lịch sử và composite FK để tag cùng project. Mỗi site chạy một instance server; giá trị live nằm trong bộ nhớ của nó. Modbus: xem [Modbus TCP](../docs/modbus-tcp.md).

Simulator tích hợp mặc định: `opc.tcp://127.0.0.1:4840/UA/FineSimulator`, anonymous. Các node `ns=1;s=Temperature`, `Pressure`, `Speed`, `Flow`, `Running`, `Alarm`, `Counter`, `Setpoint`; Setpoint ghi được trong khoảng 0–100. Ngoài ra có 1000 tag live `ns=1;s=Live.Tag0001…Tag1000` và 50.000 tag tải `ns=1;s=FineSimulator.Load.Tag00001…` (nhóm 500).

[Simulator độc lập](../opcua-simulator/README.md) có endpoint/node khác. Chọn cổng khác hoặc tắt simulator tích hợp khi chạy đồng thời.

## Release và triển khai file

Build runtime trước bằng `npm run build:runtime` trong frontend. Xem [hướng dẫn release/runtime](../docs/releases-runtime.md) để biết trạng thái build, activate, export/import và cấu trúc storage.

Reverse proxy phải chuyển `/api` (gồm WebSocket), `/uploads`, `/runtime/`, `/runtime-releases/`, `/runtime-template/` về backend. `dist/` frontend Designer được phục vụ riêng với SPA fallback. Lưu bền PostgreSQL, upload, runtime SQLite, release storage và khóa mã hóa; thư mục work dùng cho file tạm.

## Scripts và kiểm tra

| Lệnh                                       | Công dụng                                         |
| ------------------------------------------ | ------------------------------------------------- |
| `pnpm start:dev`                           | Nest watch                                        |
| `pnpm build`                               | Nest build                                        |
| `pnpm start:prod`                          | Chạy `dist/main.js`                               |
| `pnpm test`, `pnpm test:watch`             | Jest unit/service tests                           |
| `pnpm test:e2e`                            | Supertest/e2e theo cấu hình test                  |
| `pnpm lint`, `pnpm format`                 | Có sửa file                                       |
| `pnpm prisma:generate`                     | Sinh Prisma Client                                |
| `pnpm prisma:deploy`                       | Áp dụng migrations đang thiếu                     |
| `pnpm prisma:migrate --name <change_name>` | Tạo/áp dụng migration phát triển                  |
| `pnpm prisma:seed`                         | Ghi dữ liệu demo                                  |
| `pnpm bench:tag-values`                    | Benchmark đường realtime                          |
| `pnpm setup:50k-tags`                      | Script tạo dữ liệu tải; đọc script trước khi chạy |
| `pnpm modbus:simulator`                    | Modbus TCP simulator `127.0.0.1:5020`             |
| `pnpm migrate:script-actions`              | Script chuyển đổi action; đọc script trước khi chạy |

E2E có ghi dữ liệu chỉ chạy khi bật cờ: `RELEASE_E2E=1` (releases; DATABASE_URL localhost có tên database kết thúc `_test`), `HMI_E2E=1` và `DATASOURCES_E2E=1` (DATABASE_URL localhost). E2E dùng storage tạm, tắt Redis, simulator và worker tự động. Không dùng database phát triển có dữ liệu quan trọng.

Ví dụ benchmark không cần database/login:

```bash
pnpm bench:tag-values --tags=10000 --clients=20 --duration=30 --compare-http
```

Đọc options trong `scripts/tag-values-benchmark.ts` khi đo polling, subscription hoặc server đang chạy. Không coi con số benchmark là bảo đảm tải production.

## Chẩn đoán nhanh

| Hiện tượng                         | Kiểm tra                                                                       |
| ---------------------------------- | ------------------------------------------------------------------------------ |
| Server không khởi động             | Biến bắt buộc, kết nối PostgreSQL, migration, cổng bị chiếm                    |
| Runtime/build release lỗi          | `dist-runtime/index.html`, RUNTIME_TEMPLATE_DIR, buildError, quyền ghi storage |
| Runtime yêu cầu reload             | Release active đã thay đổi; tải lại tab                                        |
| OPC UA không kết nối               | Host allowlist, endpoint, security mode, cổng simulator                        |
| Không tạo/test database connection | Khóa mã hóa, quyền ADMIN của dự án, host/port/TLS                              |
| Không có giá trị live              | Host allowlist, endpoint, log `TagValueCollector`                              |
| 401 hoặc cookie không được gửi     | Origin, credentials, Secure/SameSite, phiên Designer              |

Database cũ khởi tạo bằng SQL độc lập cần đối chiếu migration history trước khi baseline. Không áp dụng recipe baseline/seed chung cho mọi database; xem [database README](../database/README.md).
