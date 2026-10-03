# FINE Designer Web

Frontend của FINE Designer: React 19 + TypeScript (strict) + Vite, Tailwind CSS 4 + shadcn/ui, TanStack Query, Zustand, React Hook Form + Zod và i18next (vi/en/zh). Mã nguồn tổ chức theo feature (`src/features/<feature>`); chi tiết kiến trúc ở [`docs/architecture.md`](docs/architecture.md).

Xác thực dùng access token trong memory và refresh token trong cookie `HttpOnly`. Mọi request gửi cookie với `credentials: 'include'`; khi access token hết hạn, client refresh một lần (dùng chung cho các request đồng thời) rồi gửi lại request.

## Chạy local

```bash
npm install
npm run dev
```

Mở `http://localhost:5173`. Backend chạy ở cổng `3000`; dev server proxy `/api` và `/uploads` sang backend nên có thể khởi động cùng lúc. Bản build dùng `VITE_API_URL` (mặc định `/api`), xem `.env.example`.

## Scripts

| Lệnh                    | Mục đích                                 |
| ----------------------- | ---------------------------------------- |
| `npm run dev`           | Dev server                               |
| `npm run build`         | Type-check (`tsc -b`) và build bằng Vite |
| `npm run build:runtime` | Build FE Runtime riêng (`dist-runtime/`) |
| `npm run preview`       | Chạy bản build                           |
| `npm test`              | Chạy test một lần (Vitest + jsdom)       |
| `npm run test:watch`    | Test ở chế độ watch                      |
| `npm run validate`      | Type-check, ESLint và Prettier check     |
| `npm run lint:fix`      | Sửa lỗi ESLint tự động                   |
| `npm run format`        | Format bằng Prettier                     |

## Runtime build riêng

`npm run build:runtime` build target Runtime (`runtime.html` → `src/runtime/main.tsx`) vào `dist-runtime/`: chỉ màn hình vận hành, phiên runtime/designer và renderer widget, không có giao diện Designer, editor hay quản trị. Server dùng thư mục này làm template (`RUNTIME_TEMPLATE_DIR`) và tạo một bản dist cho mỗi phiên bản khi Publish; xem `designer-server/README.md`.

- Server phục vụ `/runtime/:projectId[/...]` (bản đang active), `/runtime-releases/...` và `/runtime-template/...`. Khi triển khai, định tuyến các đường dẫn này tới server như `/api` và `/uploads`.
- Dev server proxy các đường dẫn này sang backend. Để sửa giao diện runtime với hot reload trong app designer, chạy `FINE_RUNTIME_DEV=spa npm run dev` (giữ `/runtime/*` trong dev server).
- Tab runtime gắn với phiên bản đã tải: khi có phiên bản mới hoặc rollback, tab hiển thị thông báo tải lại; ghi tag từ tab cũ bị server từ chối (`RELEASE_OUTDATED`).

## Route chính

- `/login`, `/register` — đăng nhập, đăng ký
- `/projects`, `/projects/new`, `/projects/:projectId`, `/projects/:projectId/screens` — dự án và màn hình
- `/designer/:screenId` — trình thiết kế
- `/preview/:screenId` — xem trước màn hình
- `/runtime/:projectId[/:screenId]` — chạy dự án đã xuất bản
- `/users`, `/roles`, `/connections`, `/system-health` — quản trị (theo quyền)
- `/settings` (và các trang con), `/profile` — cài đặt và hồ sơ

## Tài liệu

- [`AGENTS.md`](AGENTS.md) — quy ước code, cấu trúc thư mục, cách kiểm tra.
- [`STYLE_GUIDE.md`](STYLE_GUIDE.md) — design system.
- [`docs/architecture.md`](docs/architecture.md) — luồng dữ liệu, phiên đăng nhập, designer store, i18n.
- [`docs/project-code.md`](docs/project-code.md) — liên kết HTML/script vào widget.
