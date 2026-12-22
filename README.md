# FineDesign

Ứng dụng Web SCADA/HMI để thiết kế màn hình, kết nối dữ liệu công nghiệp và vận hành dự án đã xuất bản. Tài liệu này đối chiếu với source trong workspace ngày 23/10/2026; không phải cam kết rằng mọi tính năng đã được kiểm thử trên môi trường triển khai.

## Thành phần

| Thư mục                                      | Vai trò                                                | Công cụ                               |
| -------------------------------------------- | ------------------------------------------------------ | ------------------------------------- |
| [designer-web](designer-web/README.md)       | Designer, quản trị, preview và bản build runtime riêng | React 19, TypeScript 5.9, Vite 7, npm |
| [designer-server](designer-server/README.md) | REST API, xác thực, OPC UA/Modbus TCP, WebSocket, cảnh báo/historian, release worker | NestJS 11, Prisma 6, pnpm             |
| [database](database/README.md)               | SQL độc lập và tài liệu schema                         | PostgreSQL                            |
| [opcua-simulator](opcua-simulator/README.md) | OPC UA server độc lập để thử nghiệm                    | Node.js, pnpm                         |

Prisma schema và migrations trong `designer-server/prisma/` là nguồn schema cho backend. Datasource (kết nối OPC UA/Modbus TCP, biến nội bộ) và tag thuộc từng project (`/api/projects/:projectId/datasources`). Kết nối database ngoài là tài nguyên riêng của từng dự án, dùng cho widget DATA_TABLE (truy vấn SELECT chỉ đọc) và Trợ lý thiết kế. Tài khoản runtime nằm trong schema PostgreSQL riêng của từng dự án (`proj_<id>`), tách khỏi tài khoản designer.

## Chạy local

Cần Node.js tương thích các package (simulator yêu cầu từ 22.13.0), npm, pnpm và Docker Compose hoặc PostgreSQL có sẵn. Chạy các lệnh dưới từ thư mục gốc, mỗi ứng dụng trong một terminal riêng.

```bash
cd designer-server
pnpm install
cp .env.example .env
```

Sửa cấu hình local trong `.env`, đặc biệt `DATABASE_URL` và `JWT_SECRET`. Sau khi xác nhận database đích là local:

```bash
docker compose up -d postgres
pnpm prisma:generate
pnpm prisma:deploy
pnpm start:dev
```

Seed là bước tùy chọn dành cho database demo: `pnpm prisma:seed`. Đọc [hướng dẫn database](database/README.md) trước khi dùng với database có dữ liệu.

Trong terminal khác:

```bash
cd designer-web
npm install
npm run build:runtime
npm run dev
```

- Designer: `http://localhost:5173`.
- API: `http://localhost:3000/api`; health: `/api/health`.
- Swagger: `http://localhost:3000/api/docs`, chỉ bật ngoài production.
- Tài liệu HTML: `http://localhost:5173/docs.html`.
- Runtime: `/runtime/:projectId`, được proxy sang backend để phục vụ bản release.

Backend có simulator tích hợp mặc định ở cổng 4840. Nếu dùng package simulator độc lập đồng thời, đổi cổng của một trong hai.

## Luồng sử dụng

1. Đăng nhập; tài khoản cần quyền phù hợp để tạo dự án và mở Designer.
2. Tạo kết nối OPC UA/Modbus TCP và tạo/import tag (hoặc biến nội bộ) cho dự án.
3. Thiết kế màn hình, cấu hình binding, action, popup, code và bản dịch; chờ autosave.
4. Preview để kiểm tra bản nháp. Preview và runtime là hai luồng khác nhau.
5. Publish tạo release và xếp hàng build. Bản đang active chỉ được thay khi build mới sẵn sàng và còn yêu cầu kích hoạt.
6. Thiết kế màn hình đăng nhập runtime, cấu hình role/quyền và tài khoản runtime của dự án, rồi chọn trạng thái vận hành. Publish không tự chuyển dự án sang RUNNING; cảnh báo và historian chỉ chạy khi dự án RUNNING.

## Tài liệu theo nhu cầu

- [Mục lục tài liệu](docs/README.md)
- [Kiến trúc HMI thực tế](docs/hmi-architecture.md)
- [Frontend và state](designer-web/docs/architecture.md)
- [UI và component](designer-web/STYLE_GUIDE.md)
- [HTML/script của dự án](designer-web/docs/project-code.md)
- [Backend, cấu hình và vận hành](designer-server/README.md)
- [Publish, runtime, export/import](docs/releases-runtime.md)
- [Đóng gói & triển khai Native 1-click (Windows `.exe` / Linux `.run`, không cần Docker)](docs/native-deployment.md)
- [Modbus TCP](docs/modbus-tcp.md)
- [Kết nối database của dự án](docs/database-connections.md)
- [Schema](database/docs/database-schema.md) và [quan hệ](database/docs/erd.md)

Trang `/api-docs` trong app hiện là placeholder; `/audit-logs` đã nối `GET /api/audit-logs`. Backend có module monitoring: cảnh báo theo tag (`tag_alarms`/`alarm_events`), historian (`tag_samples`, khi tag bật lưu lịch sử) và retention theo `*_RETENTION_DAYS`; chỉ chạy khi `MONITORING_ENABLED` và dự án RUNNING. Backend đã có ScreenDocument và component version, nhưng frontend hiện vẫn sử dụng widget store và lưu qua `/screens/:id/design`.

## Kiểm tra khi phát triển

Frontend: `npm run validate`, `npm test`; thêm `npm run build` và `npm run build:runtime` khi tác động bundle. Backend: test liên quan và `pnpm build`; e2e cần môi trường test phù hợp. Simulator: `pnpm validate`, `pnpm build`.

Quy tắc đóng góp nằm trong [AGENTS.md](AGENTS.md) và các file cùng tên của từng package. Các báo cáo trong `.agents/tasks/`, `.kiro/` và `semantic-review/` là lịch sử công việc, không thay thế tài liệu hiện hành.
