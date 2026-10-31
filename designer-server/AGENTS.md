# AGENTS.md — FINE Designer Server

Hướng dẫn này áp dụng cho toàn bộ `designer-server/` và bổ sung cho `../AGENTS.md`.

## Stack và package manager

- NestJS 11, TypeScript 5.9, Prisma 6 và PostgreSQL.
- Passport JWT, access token và refresh-token session.
- `class-validator`/`class-transformer` cho DTO validation.
- Jest và Supertest cho test.
- pnpm với `pnpm-lock.yaml` và `pnpm-workspace.yaml`.

Dùng pnpm trong package này; không tạo npm/Yarn/Bun lockfile.

## Commands

Chạy trong `designer-server/`:

```bash
pnpm install
docker compose up -d postgres
pnpm prisma:generate
pnpm prisma:deploy
pnpm start:dev
pnpm build
pnpm test
pnpm test:e2e
```

Các lệnh có thể ghi file hoặc dữ liệu:

```bash
pnpm lint
pnpm format
pnpm prisma:migrate --name <change_name>
pnpm prisma:seed
```

- API mặc định: `http://localhost:3000/api`.
- Swagger: `http://localhost:3000/api/docs` (chỉ ngoài production); health: `http://localhost:3000/api/health`, readiness `/api/health/ready`.
- `pnpm lint` có `--fix` và `pnpm format` ghi lại file. Chỉ chạy khi thay đổi tự động đó nằm trong phạm vi.
- Không chạy migrate/seed nếu chưa xác nhận đúng local database từ `.env`.

## Kiến trúc source

```text
src/main.ts                              bootstrap, CORS, pipes, filters, Swagger
src/app.module.ts                        module registration, global guards và interceptor
src/health.controller.ts                 /api/health, /ready, /ai
src/config/                              environment validation
src/common/decorators/                   auth/role/project metadata và current user
src/common/guards/                       authentication và authorization
src/common/filters/                      HTTP exception normalization
src/common/enums|interfaces/             shared backend contracts
src/common/http|localization|realtime|security|utils|validation/  helper dùng chung
src/database/                            Prisma module/service
src/hmi-core/                            lõi ScreenDocument/script/template dùng chung
src/modules/<domain>/<domain>.module.ts  module wiring
src/modules/<domain>/<domain>.controller.ts
src/modules/<domain>/<domain>.service.ts
src/modules/<domain>/dto/                validated request DTOs
prisma.config.ts                         Prisma CLI config (schema, migrations, seed); nạp .env
prisma/schema.prisma                     Prisma data model
prisma/migrations/                       ordered schema migrations
prisma/seed.ts, seed-casting-scada.ts    local seed
prisma/existing-schema-upgrade.sql       script chuyển đổi lịch sử, không phải cách nâng cấp chung
scripts/                                 simulator Modbus, benchmark, script tạo dữ liệu tải
```

Khi sửa API, kiểm tra:

```text
route/decorator/guard → controller → DTO → service → Prisma → response/frontend consumer
```

## NestJS conventions

- Giữ domain code trong module tương ứng; không đưa business logic vào controller.
- Controller chịu trách nhiệm HTTP contract/decorator/status; service chịu trách nhiệm nghiệp vụ và data access.
- Request body/query/params có cấu trúc phải dùng DTO và validation phù hợp.
- Global `ValidationPipe` bật `whitelist`, `forbidNonWhitelisted` và `transform`; DTO phải khai báo đầy đủ field được chấp nhận.
- Tái sử dụng decorator, enum và interface trong `src/common/` thay vì tạo bản sao.
- Đăng ký module/provider/controller mới trong module gần nhất và `AppModule` khi cần.
- Giữ API dưới global prefix `/api` và cập nhật Swagger metadata khi contract thay đổi.

## Kích thước file

- Mỗi file source tối đa **500 dòng** (không tính dòng trống và comment). ESLint `max-lines` cảnh báo; file `*.spec.ts` không áp dụng nhưng nên tách theo file được test.
- Service lớn tách theo trách nhiệm thành service/helper nhỏ trong cùng module (ví dụ `x-query.service.ts`, `x.mapper.ts`, `x.utils.ts`). Danh sách định nghĩa dài (tool, command, builtin) tách theo nhóm, mỗi nhóm một file.
- Khi file đang sửa vượt 500 dòng, tách trước rồi mới thêm tính năng. Các file cũ đang vượt giới hạn sẽ được tách dần.

## Authentication và authorization

- `JwtAuthGuard`, `RolesGuard`, `PermissionsGuard` và `ProjectAccessGuard` là global guards trong `AppModule`; `ProjectChangesInterceptor` là global interceptor.
- Endpoint mới mặc định chịu global guards. Chỉ dùng public decorator khi endpoint thực sự không cần authentication.
- Dùng role/project-access decorators hiện có; không viết kiểm tra quyền rời rạc nếu guard đã hỗ trợ.
- Không nới quyền, bỏ guard hoặc thay đổi CORS/cookie chỉ để test chạy qua.
- Không log access token, refresh token, password, password hash hoặc cookie.
- Thay đổi refresh-session phải xem xét logout, rotation/revocation, cookie settings và frontend retry flow.

## Prisma và database

- `prisma/schema.prisma` và `prisma/migrations/` là nguồn schema runtime của backend.
- Không chỉnh sửa migration đã được áp dụng; tạo migration mới cho schema change.
- Không sửa Prisma Client generated code; sau khi đổi schema, chạy `pnpm prisma:generate`.
- Dùng transaction khi một nghiệp vụ phải ghi nhiều bản ghi một cách nguyên tử.
- Kiểm tra ownership/project membership trước khi đọc hoặc sửa tài nguyên thuộc project.
- Tránh trả password hash, refresh-session secret hoặc field nội bộ trong API response.
- Nếu schema change ảnh hưởng SQL/tài liệu độc lập ở `../database/`, cập nhật chúng trong cùng phạm vi.

## Environment và security

- Environment được kiểm tra qua `src/config/env.validation.ts`; biến mới phải được validate khi cần.
- Chỉ cập nhật `.env.example` bằng giá trị mẫu. Không sửa hoặc đưa nội dung `.env` thật vào output.
- Không hard-code database URL, JWT secret, allowed origin hoặc production credential.
- Giữ body-size limit, Helmet, CORS credentials và cookie behavior trừ khi có yêu cầu nghiệp vụ rõ ràng.
- Validate input ở biên API và không tin dữ liệu từ client.

## Tests và verification

- Thay đổi backend: chạy test liên quan và `pnpm build`.
- Thay đổi shared guard/filter/auth/database: chạy `pnpm test` và test e2e liên quan nếu môi trường hỗ trợ.
- Thay đổi Prisma: chạy `pnpm prisma:generate`, kiểm tra migration và chạy build/test liên quan.
- Test success path cùng các trường hợp validation, unauthorized, forbidden, not found hoặc conflict phù hợp.
- Không sửa assertion hoặc bỏ test chỉ để che regression.
- Báo cáo chính xác test nào không chạy được do database/service phụ thuộc.
