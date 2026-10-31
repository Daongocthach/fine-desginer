# AGENTS.md — FINE Designer Web

Áp dụng cho toàn bộ `designer-web/`, bổ sung cho `../AGENTS.md`. React 19 + TypeScript strict + Vite 7, TanStack Query, Zustand, React Hook Form + Zod, i18next (`vi`/`en`/`zh`), Tailwind 4 + shadcn/ui, Vitest.

Chi tiết theo chủ đề nằm ở `docs/conventions.md` (stack, cây thư mục, routing, UI, state, forms, API/auth, designer/widgets, i18n, tests). Đọc mục liên quan **trước khi** sửa phần đó; không cần đọc hết. Tổng quan kiến trúc: `docs/architecture.md`.

## Commands

Chạy trong `designer-web/`, chỉ dùng npm (`package-lock.json` là chuẩn; không cập nhật `pnpm-lock.yaml` cũ):

```bash
npm run dev            # :5173, proxy /api, /uploads, /runtime* sang :3000
npm run validate       # type-check + lint (--max-warnings=0) + format:check
npm test               # vitest run
npm run build          # tsc -b && vite build → dist/
npm run build:runtime  # FE Runtime → dist-runtime/
```

## Luật bắt buộc

1. Đọc page/feature mục tiêu và file lân cận trước khi sao chép pattern. Source/config hiện tại ưu tiên hơn tài liệu.
2. Không sửa tay `dist/`, `dist-runtime/`, `node_modules/`, `tsconfig.tsbuildinfo`.
3. App chạy trong mạng nhà máy không Internet: không tải font/ảnh/script/style từ URL ngoài; đưa vào `public/` hoặc dependency npm.
4. Không thêm dependency/kiến trúc nếu không thực sự cần; dependency mới ghim phiên bản chính xác.
5. UI dùng shadcn/ui primitives trong `src/common/components/ui/` và Tailwind tokens; không viết `<button>`, `<table>`, `<label>` trần (ESLint chặn; widget HMI và trình sửa bảng trên canvas được miễn), có primitive nào (Avatar, Card, Badge, Tabs, Command, Input…) thì dùng primitive đó, không ghi đè bo góc/màu của Button. Tuân thủ `STYLE_GUIDE.md`.
6. Mở trang/dialog/panel phải hiện khung ngay, phần đang tải dùng fallback; không `<Suspense fallback={null}>`.
7. Mọi text hiển thị qua `t()`; thêm key cho cả `vi`, `en`, `zh` trong cùng thay đổi.
8. Request backend chỉ qua `@/services/api` trong `features/*/services`, đọc/ghi qua hook TanStack Query, query key từ `<feature>.keys.ts`. Khi API contract đổi, cập nhật service, type, mapper và UI consumer cùng lúc.
9. Auth designer chỉ dùng `useAuthStore`; token chỉ trong memory. Phiên runtime chỉ qua `runtime-session.store.ts` + `runtimeRequest`.
10. Mỗi file source tối đa **500 dòng** (ESLint `max-lines`, lint fail khi vượt). Component chỉ render; logic vào `hooks/useX.ts`, hàm thuần vào `*.utils.ts`. File gần 500 dòng thì tách trước rồi mới thêm tính năng. Không thêm file vào `LEGACY_LONG_FILES`.
11. Không `any`, `@ts-ignore`; page default export, còn lại named export.
12. Bug fix và behavior mới cần test hồi quy đặt cạnh code.

## Verification

- Sau mỗi thay đổi code: `npm run validate` và `npm test`.
- **Luôn chạy `npm run build` sau mỗi lần sửa**, kể cả thay đổi nhỏ (text, style, locale). `dist/` đang được host ra link ngoài qua Cloudflare.
  - Build ngay trong thư mục `designer-web/` này; không build ở bản sao.
  - Sửa phần runtime (`src/runtime/`, `RuntimeWidgetCanvas`, renderer widget) thì chạy thêm `npm run build:runtime`.
  - Build lỗi: sửa tới khi pass. Không chạy được build thì báo rõ cho người dùng, không tuyên bố đã cập nhật bản host.
  - Khi bàn giao, ghi rõ đã build lúc nào và kết quả.
- Không tuyên bố đã kiểm tra một bước nếu chưa chạy; nói rõ bước nào chưa chạy và lý do.
