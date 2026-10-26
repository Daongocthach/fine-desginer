# FINE Designer Web

Frontend React 19 + TypeScript 5.9 + Vite 7, dùng Tailwind CSS 4 và shadcn/ui. TanStack Query quản lý server state, Zustand quản lý state dùng chung, React Hook Form + Zod cho form; giao diện hỗ trợ vi/en/zh.

## Khởi động

Chạy trong `designer-web/`:

```bash
npm install
npm run dev
```

Mở `http://localhost:5173`. Backend mặc định ở cổng 3000. Dev luôn gọi `/api`; bản build đọc `VITE_API_URL`, fallback `/api`. Xem `.env.example` và [http-client](src/services/api/http-client.ts).

Vite dev và preview proxy `/api` (có WebSocket), `/uploads` và các đường runtime sang backend. `npm run preview` dùng cổng 4173; cấu hình CORS cần khớp browser origin khi triển khai khác origin.

## Scripts

| Lệnh                                      | Công dụng                                     |
| ----------------------------------------- | --------------------------------------------- |
| `npm run dev`                             | Dev server                                    |
| `npm run build`                           | `tsc -b` và Vite → `dist/`                    |
| `npm run build:runtime`                   | Type-check và build runtime → `dist-runtime/` |
| `npm run preview`                         | Xem bản build                                 |
| `npm run type-check`                      | TypeScript, không emit                        |
| `npm run lint` / `npm run lint:fix`       | ESLint; lệnh thứ hai sửa file                 |
| `npm run format:check` / `npm run format` | Prettier; lệnh thứ hai sửa file               |
| `npm test` / `npm run test:watch`         | Vitest một lần / watch                        |
| `npm run validate`                        | Type-check + lint + format:check              |

Dùng npm theo quy ước package. Không đổi lockfile trong thay đổi tài liệu.

## Route đã đăng ký

| Route                                                                                                   | Nội dung                           |
| ------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `/login`, `/register`                                                                                   | Xác thực designer                  |
| `/projects`, `/projects/new`                                                                            | Danh sách và tạo dự án             |
| `/projects/:projectId`                                                                                  | Chi tiết dự án                     |
| `/projects/:projectId/dashboard`                                                                        | Dashboard dự án                    |
| `/projects/:projectId/database`                                                                         | Kết nối database ngoài             |
| `/projects/:projectId/screens`                                                                          | Quản lý màn hình                   |
| `/designer/:screenId`, `/preview/:screenId`                                                             | Thiết kế và preview                |
| `/runtime/:projectId[/:screenId]`                                                                       | Runtime; quyền theo tài khoản runtime của dự án (tài khoản designer không mở) |
| `/users`, `/roles`, `/audit-logs`                                                                       | Quản trị theo quyền (`/audit-logs`: nhật ký kiểm toán, quyền `users.manage`) |
| `/system-health`, `/profile`, `/settings`                                                               | Hệ thống, hồ sơ, cài đặt           |
| `/settings/help`, `/settings/feedback`, `/settings/terms`, `/settings/privacy`, `/settings/device-info` | Các trang hỗ trợ/cài đặt           |
| `/settings/access-tokens`                                                                               | Personal access token (MCP)        |
| `/scada-demo`                                                                                           | Trang demo SCADA (cần đăng nhập)   |
| `/api-docs`                                                                                             | Placeholder                        |

`/`, `/dashboard`, `/connections` và `/projects/:projectId/data-sources` chuyển về `/projects`; kết nối truyền thông nằm trong tab Communication của designer theo từng dự án. Quyền route xem tại [router.tsx](src/app/router.tsx); kiểm tra quyền thật vẫn nằm ở server.

## Hai bản build

Designer dùng `src/app/main.tsx`. Runtime dùng `runtime.html` → `src/runtime/main.tsx`, có router và UI vận hành riêng, tạo `runtime-build.json` để nhận diện bản template. Backend sao chép template này vào release build.

Để phát triển UI runtime bằng HMR trong SPA:

```bash
FINE_RUNTIME_DEV=spa npm run dev
```

Mặc định `/runtime/*` được proxy sang backend; cần có runtime template đã build. Sau publish hoặc rollback, tab cũ hiển thị yêu cầu reload và server từ chối ghi với release cũ.

## Tài liệu

- [Kiến trúc frontend](docs/architecture.md)
- [UI/component](STYLE_GUIDE.md)
- [HTML/script](docs/project-code.md)
- [HMI và đường lưu thiết kế thực tế](../docs/hmi-architecture.md)
- [Release/runtime](../docs/releases-runtime.md)
- [Quy ước code và kiểm tra](AGENTS.md)

Tài liệu HTML đọc nhanh được phục vụ tại `/docs.html`. Các README và docs trong repository là bản tra cứu chi tiết.
