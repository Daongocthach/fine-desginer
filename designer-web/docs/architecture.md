# Kiến trúc frontend

## Tổ chức source

```text
src/app/                 entry, providers, router của Designer
src/runtime/             entry và app của bản runtime riêng
src/pages/               page theo route, lazy-load
src/layouts/             layout dùng chung
src/features/            component, hook, service, type, schema theo domain
src/services/api/        designer HTTP client, runtime HTTP client, ApiError
src/providers/           auth, query, theme
src/common/components/   UI primitive, form, feedback, data table
src/i18n/                locale vi/en/zh và validation message
src/styles/              globals, designer, login
```

Domain hiện có gồm access-control, auth, database-connections, datasources, designer, project-code, projects, runtime, screens, settings, system, tags, users và widgets. Route chính được mô tả trong [README](../README.md).

## Luồng request và state

Page ghép feature; component dùng hook; hook TanStack Query gọi service; service gọi API client. Query key tập trung theo domain, mutation cập nhật hoặc invalidate cache đúng phạm vi. Truyền AbortSignal xuống service cho request đọc.

Server state nằm trong TanStack Query. Client state dùng chung nằm trong Zustand; state form/draft đơn giản ở component hoặc React Hook Form. Không sao chép response thành một store thứ hai nếu không cần draft chỉnh sửa.

## Hai loại phiên

Designer dùng `providers/auth/authStore.ts`: access token ở memory, refresh cookie HttpOnly. `AuthProvider` khôi phục phiên; `establishSession` và `endSession` dọn query cache. HTTP client dùng single-flight refresh khi gặp 401, bỏ response thuộc phiên cũ, không đăng xuất chỉ vì request bị abort.

Runtime dùng `features/runtime/stores/runtime-session.store.ts` và `runtime-http-client.ts`. Chế độ DESIGNER dùng phiên designer; PROJECT/PUBLIC dùng runtime credential. Refresh runtime được gộp theo project, không gửi nhầm token designer sang phiên tài khoản dự án. Route runtime nằm ngoài ProtectedRoute và tự xác định quyền từ API access.

## Editor hiện hành

`DesignerPage` tải screen và widget list, tạo `DesignerProvider key={screenId}`. Zustand vanilla store + reducer giữ screen, widgets, selection, undo/redo, zoom và revision cục bộ. Dùng selector hẹp; thao tác sự kiện đọc store API khi không cần subscription.

`useDesignerAutosave` gọi `useSaveScreenDesign` → `PUT /screens/:id/design`. Có debounce, retry, hàng đợi khi đang lưu và bảo vệ response cũ. Server đồng bộ widget sang ScreenDocument trong cùng transaction. Không có CAS document editor trong luồng UI này; xem [phân biệt hai đường lưu](../../docs/hmi-architecture.md).

Widget registry ở `features/widgets/components/widget-registry.ts`; palette ở `features/designer/constants/palette.constants.ts`. Designer, preview và runtime tái sử dụng renderer widget. Symbol, popup, binding/action, text template, code và localization cần được theo dõi cùng contract backend khi thay đổi.

## Realtime và publication

Tag metadata và thiết kế khác với giá trị realtime. Hook/socket của tags và runtime nhận snapshot/delta qua WebSocket; browser OPC UA dùng node-values socket riêng. Runtime tải publication và theo dõi release đang active, không tự thay thiết kế của tab đang mở sau publish/rollback.

Runtime build là target Vite riêng; backend phục vụ entry và file release. `FINE_RUNTIME_DEV=spa` chỉ thay cách proxy để phát triển runtime bằng HMR.

## Form, UI và i18n

Dùng shadcn/ui + Tailwind với tokens của `globals.css`; quy tắc chi tiết trong [STYLE_GUIDE](../STYLE_GUIDE.md). Form sử dụng React Hook Form, Zod, mapper payload và thông báo lỗi inline. Schema trả i18n key để đổi ngôn ngữ không cần validate lại.

Locale app là vi/en/zh; locale nội dung widget thuộc cấu hình ngôn ngữ của từng project. Hai lớp ngôn ngữ độc lập. Nội dung do người dùng nhập không được thay bằng bản dịch giao diện app.

## Kiểm tra

Vitest + jsdom + Testing Library, setup trong `src/test/`. Test đặt cạnh code; mock service và kiểm tra hành vi payload/cache/session thay vì chi tiết implementation. Chạy `npm run validate`, `npm test`; build khi ảnh hưởng bundle. Xem [AGENTS.md](../AGENTS.md).
