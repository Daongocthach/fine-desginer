# Quy ước chi tiết — FINE Designer Web

Tài liệu tham khảo cho `designer-web/AGENTS.md`. Đọc mục liên quan khi làm việc với phần đó; luật bắt buộc tóm tắt nằm trong `AGENTS.md`.

## Stack

- React 19, TypeScript 5.9 (`strict: true`) và Vite 7.
- React Router DOM 7 (route lazy-load), TanStack React Query 5 cho server state.
- Zustand 5 cho client state dùng chung (auth, theme, designer store theo màn hình, collaboration, designer preferences, confirm dialog, runtime session).
- React Hook Form 7 + Zod 4 (`@hookform/resolvers`) cho form.
- i18next/react-i18next với ba ngôn ngữ `vi` (nguồn), `en`, `zh`.
- Tailwind CSS 4, shadcn/ui primitives (Radix), class-variance-authority, clsx, tailwind-merge; Lucide React cho icon; Sonner cho toast.
- Monaco Editor (lazy, chỉ phần editor; dialog mở ngay với textarea tạm) cho trình sửa code dự án; CodeMirror 6 (`@codemirror/state`/`view`) cho ô sửa text template.
- acorn (phân tích export của script dự án), cmdk (`ui/command.tsx`), `@fontsource-variable/inter` (font đóng gói, không tải ngoài).
- Vitest 4 + jsdom + Testing Library cho test.
- Fetch API qua client dùng chung; không dùng Axios.
- npm với `package-lock.json`. Repo còn `pnpm-lock.yaml`/`pnpm-workspace.yaml` cũ: không cập nhật.

Lệnh phụ: `npm run preview`, `npm run lint:fix`, `npm run format`, `npm run test:watch`. `lint:fix` và `format` ghi lại file; kiểm tra phạm vi thay đổi sau khi chạy. Cảnh báo chunk > 500 kB khi build là đã biết (Monaco trong `MonacoCodeEditor`, lazy qua `code-editor-loader.utils.ts`; chunk chính chứa ba bộ locale).

## Kiến trúc source

```text
src/app/                  main.tsx (entry), App.tsx, AppProviders.tsx, router.tsx
src/runtime/              entry của FE Runtime riêng (runtime.html, vite.runtime.config.ts); không import UI designer
src/pages/                page cấp route (default export, lazy-load), chỉ ghép feature
src/layouts/              AuthLayout, DashboardLayout (+ dashboard/), DesignerLayout
src/providers/
  auth/                   authStore.ts (Zustand, token chỉ trong memory), session.ts, AuthProvider
  query/                  queryClient, QueryProvider, clearSessionQueryCache
  theme/                  themeStore.ts (Zustand), ThemeProvider
src/services/api/         http-client.ts (bearer, refresh, abort), runtime-http-client.ts, api-error.ts, index.ts
src/common/components/
  ui/                     shadcn/ui primitives (file kebab-case)
  form/                   FormSelect, FormErrorAlert, useFieldError
  feedback/               LoadingState, EmptyState, ErrorBanner, SuccessNotice, RouteFallback, ConfirmDialogHost (+ confirm.store.ts)
  data-table/             ListPagination, SortableHeaderButton
  *.tsx                   FineLogo, LanguageSwitcher, SearchField, ThemeToggleButton
src/features/<feature>/   access-control, auth, database-connections, datasources, designer, event-handlers,
                          monitoring, project-code, projects, runtime, screens, settings, system, tags,
                          users, variables, widgets
src/hooks/                hook dùng xuyên feature (usePagination, useSortState, useStableCallback, useDebouncedValue, useVirtualRows)
src/utils/                helper thuần (cn, storage, date, avatar, role-label, schema.utils)
src/i18n/                 config.ts, validation.ts, locales/{vi,en,zh}.ts
src/constants/            routes.ts (ROUTES, ROUTE_PATTERNS, paths), app.constants.ts
src/types/                type dùng xuyên feature (user.types.ts)
src/styles/               globals.css (design tokens), designer.css, login.css, fonts.css
src/test/                 setup.ts, render.tsx (helper test), fixtures/
```

Cấu trúc một feature (chỉ tạo thư mục khi cần):

```text
features/<feature>/
  components/             UI của feature (named export)
  hooks/                  useQuery/useMutation và hook UI của feature
  services/               *.service.ts gọi `api` từ `@/services/api`
  schemas/                *.schema.ts (Zod) + type form suy ra từ schema
  stores/                 *.store.ts (Zustand) khi state cần chia sẻ trong feature
  types/                  *.types.ts (request/response và domain type)
  utils/                  *.utils.ts / *.mapper.ts thuần, dễ test
  constants/              *.constants.ts
  <feature>.keys.ts       query key factory
  index.ts                barrel cho API không phải UI
```

## Routing và page

- Khai báo route tập trung tại `src/app/router.tsx`; page lazy-load qua `lazyRoute(...)`.
- Route cần đăng nhập nằm dưới `ProtectedRoute`; route cần quyền dùng `PermissionRoute permissions={[PERMISSIONS.x]}`.
- Dùng `ROUTES`, `ROUTE_PATTERNS` và `paths.*()` trong `src/constants/routes.ts`; không lặp chuỗi route.
- Page dùng default export (cho lazy route); mọi component/layout khác dùng named export.
- Khi redirect sau đăng nhập, giữ intended destination từ router state (`useRedirectAfterAuth`).
- Không tạo link đến route chưa đăng ký mà không bổ sung xử lý route tương ứng.

## Components, UI và styling

- Toàn bộ UI tuân thủ `STYLE_GUIDE.md`. Button, form control (`Input`, `SelectTrigger`, `Textarea`, `NumberInput`, `ColorInput`), `Card`, `Badge` và ảnh UI bo `rounded-lg` (8px, `--radius: 0.5rem`) ở mọi kích thước, kích thước mặc định `md` (`h-9` / 36px). Không ghi đè bo góc hay màu của Button bằng className. Form control dùng nền token `bg-field` và viền `border-input`; không override bằng `bg-white`/`dark:bg-[#...]`.
- Form field luôn có nhãn: dùng prop `label` (kèm `hint`, `error`, `required`, `labelPlacement`) của control hoặc `FormField`. Chỉ dùng `aria-label` khi ngữ cảnh đã có nhãn hiển thị rõ.
- Primitives trong `src/common/components/ui/` (`Button`, `Badge`, `Chip`, `Input`, `Label`, `FormField`, `Textarea`, `Select`, `NumberInput`, `ColorInput`, `Card`, `Dialog`, `AlertDialog`, …). Primitive mới thêm theo chuẩn shadcn/ui (`components.json` trỏ alias về `@/common/components/ui` và `@/utils/cn`).
- Dùng Tailwind classes với design tokens trong `src/styles/globals.css` (`bg-background`, `text-foreground`, `bg-primary`, `border-border`, `text-muted-foreground`, `ring-ring`, …). Hạn chế CSS thủ công/inline style, trừ canvas/animation SCADA đặc thù.
- Component feature-specific ở trong feature; chỉ đưa vào `src/common/components` khi nhiều feature dùng.
- Semantic HTML; control tương tác có keyboard behavior và accessible name. Icon-only button cần `aria-label` hoặc label liên kết. Lỗi động dùng `role="alert"`.
- **Bấm là hiện ngay**: mở trang/dialog/popup/sheet/panel phải hiện khung giao diện ngay; phần đang tải hiển thị fallback (`Loader2`/skeleton) hoặc control thay thế dùng được (textarea trước khi Monaco tải xong). Không dùng `<Suspense fallback={null}>` hay chờ tải xong mới render dialog. Chỉ lazy phần nặng bên trong; nếu lazy thì preload khi rảnh hoặc khi hover.
- Khi sửa layout, kiểm tra breakpoint `900px` và `600px` nếu màn hình bị ảnh hưởng.

## TypeScript và file conventions

- Dùng `import type` cho import chỉ dùng làm type. Tránh `any`; dùng type cụ thể hoặc `unknown` kèm narrowing. Không `@ts-ignore`/`@ts-nocheck`.
- Naming: component `PascalCase.tsx`; hook `useX.ts`; `x.service.ts`, `x.schema.ts`, `x.mapper.ts`, `x.types.ts`, `x.utils.ts`, `x.constants.ts`, `x.store.ts`; query key `<feature>.keys.ts`; test `*.test.ts(x)` cạnh file được test.
- Barrel `features/<feature>/index.ts` chỉ export API không phải UI. Import component theo đường dẫn file. Import chéo feature qua module con (ví dụ `@/features/projects/types`) để tránh vòng import.
- Lazy component dùng named export: `lazy(() => import('./X').then((module) => ({ default: module.X })))`.
- Alias `@/*` → `src/*` trong cả `tsconfig.json` và `vite.config.ts`; giữ đồng bộ.
- Không tạo type trùng lặp nếu đã có trong feature hoặc `src/types/`.
- ESLint `react-refresh/only-export-components`: file component chỉ export component; hằng/hàm dùng chung đặt vào `*.constants.ts`/`*.utils.ts`. Biến lazy trong router đặt tên camelCase.

## Kích thước file và tách logic/giao diện

- Giới hạn 500 dòng không áp dụng cho test, `src/i18n/locales/**` và `src/features/*/content/**`.
- Component nhiều section/tab/widget: mỗi phần một file con, file cha chỉ ghép lại.
- `LEGACY_LONG_FILES` trong `eslint.config.js` là danh sách file cũ đang vượt giới hạn, chờ tách. Tách xong file nào thì xóa khỏi danh sách; không thêm file mới vào danh sách.

## State và data flow

- Server state: TanStack Query là source of truth. Không sao chép server state sang local state trừ khi cần draft chỉnh sửa riêng.
- Client state dùng chung: Zustand. Auth của designer dùng duy nhất `useAuthStore` (`providers/auth/authStore.ts`); theme dùng `themeStore`. Ngoại lệ duy nhất: phiên tài khoản runtime nằm ở `features/runtime/stores/runtime-session.store.ts` và chỉ đi qua `runtimeRequest` (`services/api/runtime-http-client.ts`); không dùng cho API designer.
- State chỉ thuộc một component/form đơn giản: `useState`.
- Subscribe Zustand bằng selector hẹp hoặc `useShallow`; trong event handler đọc `store.getState()`.
- Persistence đi qua `storage`/`STORAGE_KEYS` trong `src/utils/storage.ts`.

## Forms

- Mỗi form có schema Zod trong `schemas/*.schema.ts`; dùng helper `requiredText`, `optionalText`, `secretText`, `integerInRange` (`src/utils/schema.utils.ts`).
- Message lỗi của schema là i18n key qua `validationMessage(...)` (`src/i18n/validation.ts`); hiển thị bằng `useFieldError`/`translateValidationMessage`.
- `useForm({ resolver: zodResolver(schema) })`; đọc giá trị bằng `useWatch` (không dùng `watch()`), control tuỳ biến dùng `Controller`.
- Mapper `toXPayload(values)` chuyển form values sang DTO (trim, bỏ field rỗng, giữ chuỗi rỗng khi người dùng cố ý xóa giá trị).
- Lỗi server hiển thị inline bằng `FormErrorAlert`; toast chỉ cho thông báo kết quả.

## API và authentication

- Mọi request đi qua `api`/`httpClient` trong `@/services/api` (dùng trong `features/*/services`). Page/component không gọi `fetch` hoặc service trực tiếp (ngoại lệ: `DesignerPage` tải screen rồi widgets bằng `queryClient.fetchQuery`, `staleTime: 0`).
- Server state từ React đi qua hook TanStack Query theo domain trong `features/<feature>/hooks`.
- Query key lấy từ factory `<feature>.keys.ts`; sau mutation, `setQueryData` và/hoặc `invalidateQueries` đúng phạm vi.
- Truyền `signal` của TanStack Query xuống service để hủy request.
- Giữ prefix `/api` ở base URL; service chỉ truyền path. Dùng `withQuery(path, params)` cho query string.
- Client gửi bearer access token và `credentials: 'include'` để refresh cookie `HttpOnly` hoạt động. Access token chỉ ở memory; không lưu `localStorage` hoặc log token.
- Gặp `401`: một refresh promise duy nhất cho các request đồng thời, không retry auth endpoint. Refresh bị abort không đăng xuất; refresh thất bại ném `ApiError` code `SESSION_EXPIRED`. Response của phiên cũ bị bỏ qua.
- Đăng nhập/đăng xuất qua `establishSession`/`endSession` (`providers/auth/session.ts`), cả hai đều xóa query cache.
- Chuẩn hóa lỗi bằng `ApiError`/`getErrorMessage(error, fallback)`; lỗi mạng thành `errors.network`. Không nuốt lỗi hoặc để loading treo.

## Designer và widgets

- Shape widget: `DesignerWidget` trong `src/features/widgets/types/widget.types.ts`; type của designer trong `src/features/designer/types/`.
- `src/features/widgets/components/widget-registry.ts` ánh xạ widget type sang renderer; `WidgetRenderer`/`RuntimeWidgetCanvas` dùng chung cho designer, preview và runtime.
- Palette mặc định: `src/features/designer/constants/palette.constants.ts`. Text khởi tạo của widget mới dịch lúc chèn bằng `localizeWidgetDefaults` (key `widgets.defaults.<TYPE>.<field>`).
- Designer store là Zustand vanilla store riêng cho từng màn hình: `DesignerProvider` (tạo trong `DesignerScreenLoader` có key theo `screenId`), `useDesignerStore(selector)`, `useDesignerActions()`, `useDesignerStoreApi()`. Chuyển trạng thái trong reducer thuần `designer.reducer.ts` (undo/redo, `documentRevision` tăng cả khi load); selector dùng chung trong `designer.selectors.ts`.
- Autosave (`useDesignerAutosave`) chỉ đánh dấu đã lưu khi revision còn khớp; mỗi lần lưu gửi `expectedVersion` (designVersion), `409 DESIGN_VERSION_CONFLICT` dừng autosave (`saveConflict`) tới khi tải lại, hoặc tự rebase khi đang cộng tác. Không bỏ qua cơ chế này.
- Thêm widget type: đồng bộ type, palette, registry, renderer, property panel, key i18n (`designer.palette.items.<TYPE>`, `widgets.defaults.<TYPE>.*`) và API/database contract.
- Giữ rõ đơn vị và hệ tọa độ của `x`, `y`, `width`, `height`; không trộn pixel, tỷ lệ hoặc phần trăm.

## i18n

- `src/i18n/locales/vi.ts` là nguồn; `en.ts` và `zh.ts` có type `TranslationResource` nên phải đủ key như `vi`.
- Chuỗi có markup dùng `<Trans components={{ ... }}>`; số/ngày dùng `Intl` theo ngôn ngữ hiện tại (`formatDateParts`, `formatRelativeTime` trong `src/utils/date.utils.ts`).
- Ngoại lệ không cần dịch: tên thương hiệu/sản phẩm, tên ngôn ngữ bản địa, mã kỹ thuật (giao thức, mã quyền, phím tắt).
- Nội dung widget do người dùng nhập là dữ liệu dự án; bản dịch đi qua tính năng localization của dự án, không qua locale của app.

## Tests

- Vitest + jsdom; cấu hình `vitest.config.ts`, setup `src/test/setup.ts` (ngôn ngữ test mặc định `vi`).
- Dùng `renderWithProviders`, `renderHookWithProviders`, `createTestQueryClient` và `deferred` trong `src/test/render.tsx`.
- Mock service của feature (`vi.mock('../services')`) thay vì gọi mạng; test hành vi (payload, cache invalidation, thứ tự response, lỗi) thay vì chi tiết render.

## Kiểm tra thủ công

- Kiểm tra route và trạng thái bị ảnh hưởng khi thay đổi navigation, auth hoặc form.
- Thay đổi responsive: kiểm tra desktop và các breakpoint liên quan.
- Auth/API: kiểm tra success, validation error, unauthorized/expired session và network error khi phạm vi cho phép.
