# Kiến trúc FINE Designer Web

Tài liệu mô tả cách các lớp của frontend phối hợp. Quy ước code chi tiết nằm trong [`../AGENTS.md`](../AGENTS.md).

## Các lớp và chiều phụ thuộc

```text
app/router ─► pages ─► features/<f>/components ─► features/<f>/hooks ─► features/<f>/services ─► services/api ─► backend
                 │                │                        │
                 └────────────────┴──► common/components, layouts, hooks, utils, i18n, providers
```

- `pages/` chỉ ghép layout và component của feature, đọc params của route.
- Feature không import `pages/`; `common/`, `utils/`, `hooks/` không import feature.
- Import chéo feature đi qua module con (`@/features/projects/types`, `@/features/widgets/components/WidgetRenderer`), không qua component nội bộ của feature khác khi đã có API công khai.

## Server state

1. `features/<f>/services/*.service.ts` gọi `api.get/post/patch/put/delete` từ `@/services/api`, nhận `signal` để hủy.
2. `features/<f>/<f>.keys.ts` là factory key phân cấp (ví dụ `projectKeys.all → detail(id) → localization(id) → translations(id)`), cho phép invalidate theo nhánh.
3. `features/<f>/hooks` bọc service bằng `useQuery`/`useMutation`. Mutation ghi kết quả của server vào cache (`setQueryData`) rồi invalidate các nhánh bị ảnh hưởng (ví dụ lưu thiết kế làm mới cả bản dịch; tạo màn hình làm mới danh sách dự án).
4. Polling dùng `refetchInterval` của TanStack Query (dừng khi tab ẩn), ví dụ `useProject(id, { refetchInterval: PROJECT_REFRESH_MS })`.

## Phiên đăng nhập

```text
khởi động ─► AuthProvider ─► restoreSession() ─► POST /auth/refresh (cookie) ─► authStore: authenticated | unauthenticated
đăng nhập ─► establishSession(login) ─► xóa query cache ─► authStore.setSession(token, user)
request 401 ─► refresh dùng chung (single-flight) ─► gửi lại request ─► thất bại: ApiError SESSION_EXPIRED, xóa phiên + cache
đăng xuất ─► endSession(logout) ─► xóa phiên kể cả khi request lỗi ─► xóa query cache
```

- `authStore` (Zustand) giữ access token trong memory, user, trạng thái và số phiên bản của phiên (session version). Số này tăng mỗi khi phiên thay đổi (bắt đầu login/logout, nhận phiên mới, xóa phiên); response hoặc refresh thuộc phiên cũ bị bỏ qua (AbortError) thay vì ghi đè phiên mới.
- Refresh bị hủy (abort) không đăng xuất người dùng; lỗi mạng được chuẩn hóa thành `ApiError` với thông báo `errors.network`.
- `ProtectedRoute` chờ khôi phục phiên rồi chuyển về `/login` (giữ đích đến trong router state); `PermissionRoute` kiểm tra quyền của user.

## Designer

```text
DesignerPage ─► useDesignerProject (màn hình, widget, dự án, ngôn ngữ)
             └► DesignerProvider key=screenId (store riêng cho mỗi màn hình)
                 └► DesignerWorkspace ─► DesignerHeader, DesignerSidebar, DesignerCanvas, PropertyPanel, ...
```

- Store tạo bằng `createDesignerStore(initial)`; mọi thay đổi đi qua reducer thuần `designer.reducer.ts` (lịch sử undo/redo, selection, zoom, lưới, `documentRevision`).
- Component subscribe bằng selector (`designer.selectors.ts`) hoặc `useShallow`; event handler đọc `useDesignerStoreApi().getState()` để không render lại theo mọi thay đổi.
- `useDesignerAutosave` lưu sau khi người dùng ngừng thao tác; bản lưu chỉ được đánh dấu "đã lưu" nếu `documentRevision` không đổi trong lúc lưu, nên chỉnh sửa trong lúc lưu (hoặc tải lại màn hình) không bị mất trạng thái chưa lưu.
- `useEditingLocale` nạp bản dịch khi chỉnh sửa ở ngôn ngữ không phải mặc định của dự án; `useDesignerCommands` gom thao tác copy/paste/duplicate; `useKeyboardShortcuts` gắn listener một lần.
- Preview và runtime dùng chung `RuntimeWidgetCanvas`, `WidgetRenderer`, `usePopupStack` và `localizeWidgets` (nội dung widget theo ngôn ngữ dự án).

## i18n

- `i18n/config.ts` nạp `vi` (nguồn, cũng là fallback), `en`, `zh`; ngôn ngữ lấy từ `localStorage` (`i18nextLng`) rồi tới trình duyệt, và `document.documentElement.lang` đồng bộ theo ngôn ngữ.
- Schema Zod trả về key lỗi (`validationMessage`), component dịch khi hiển thị, nên đổi ngôn ngữ không cần validate lại.
- Có hai lớp ngôn ngữ: ngôn ngữ giao diện app (locale của i18next) và ngôn ngữ nội dung dự án (bản dịch widget do dự án quản lý). Text do app sinh ra trong widget (giá trị mặc định khi chưa cấu hình, tiêu đề cột mẫu, trạng thái thiết bị đã biết) theo ngôn ngữ giao diện; text người dùng nhập theo bản dịch của dự án.

## Ghi chú refactor (09/2026)

Các thay đổi hành vi có chủ đích so với phiên bản trước:

- Duplicate nhiều widget là một bước undo và chọn tất cả bản sao.
- `documentRevision` tăng khi load màn hình, nên bản lưu bắt đầu trước khi tải lại không đánh dấu nhầm chỉnh sửa mới là đã lưu.
- Xóa mô tả trong Cài đặt dự án gửi chuỗi rỗng (trước đây bị bỏ qua); lỗi form hiển thị inline.
- Polling dự án trong designer/runtime dùng `refetchInterval` thay cho `setInterval` thủ công; đồng hồ 1 giây của preview nằm trong `LiveDataStatusBadge` nên trang không render lại mỗi giây.
- Text khởi tạo của widget mới được dịch theo ngôn ngữ giao diện lúc chèn; widget đã lưu không bị thay đổi.
- Nhãn hành động của nhật ký kiểm tra lấy từ `auditLogs.actions.<code>`, thời gian tương đối dùng `Intl.RelativeTimeFormat`.
