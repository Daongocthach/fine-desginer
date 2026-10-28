# AGENTS.md — FINE Designer Web

Hướng dẫn này áp dụng cho toàn bộ `designer-web/` và bổ sung cho `../AGENTS.md`.

## Product và stack hiện tại

Frontend cung cấp đăng nhập, quản trị (người dùng, vai trò, nhật ký kiểm toán, sức khỏe hệ thống), personal access token (MCP), quản lý dự án (kết nối truyền thông/database thuộc từng dự án), trình thiết kế HMI, preview và runtime.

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
- npm với `package-lock.json`. Repo còn `pnpm-lock.yaml`/`pnpm-workspace.yaml` cũ: không cập nhật, `package-lock.json` là nguồn chuẩn.

Không giới thiệu thêm dependency/kiến trúc nếu thay đổi không thực sự cần. Khi thêm dependency, ghim phiên bản chính xác.

## Source of truth

1. Dùng npm trong package này; không tạo lockfile của pnpm, Yarn hoặc Bun.
2. Đọc target page/feature và các file lân cận trước khi sao chép pattern.
3. Cấu hình và source hiện tại được ưu tiên hơn README nếu chúng không khớp.
4. Không sửa tay `dist/`, `dist-runtime/`, `node_modules/` hoặc `tsconfig.tsbuildinfo`. `dist/` chỉ được cập nhật bằng `npm run build` (bắt buộc sau mỗi lần sửa, xem Verification).
5. App phải chạy được trong mạng nhà máy không có Internet (`../docs/site-deployment.md`): không tải font, ảnh, script hay style từ URL ngoài (CDN, Google Fonts, ảnh online). Đưa tài nguyên vào `public/` hoặc dependency npm.

## Commands

Chạy trong `designer-web/`:

```bash
npm install
npm run dev          # http://localhost:5173, proxy /api (kèm WebSocket), /uploads, /runtime*, /runtime-releases, /runtime-template sang http://localhost:3000
npm run build        # tsc -b && vite build
npm run build:runtime # FE Runtime riêng → dist-runtime/ (template cho build theo release)
npm run preview
npm run type-check
npm run lint
npm run lint:fix
npm run format
npm run format:check
npm test             # vitest run (một lần, không watch)
npm run test:watch
npm run validate     # type-check + lint + format:check
```

- API base URL: dev luôn dùng `/api` (qua proxy của Vite); build dùng `VITE_API_URL`, fallback `/api`. Biến mẫu nằm trong `.env.example`.
- Sau mỗi thay đổi code: `npm run validate`, `npm test`, rồi **luôn** `npm run build` (xem Verification).
- `npm run lint:fix` và `npm run format` ghi lại file; kiểm tra phạm vi thay đổi sau khi chạy.
- Cảnh báo chunk > 500 kB khi build là đã biết (Monaco trong `MonacoCodeEditor`, lazy qua `code-editor-loader.utils.ts`; chunk chính chứa ba bộ locale).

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

Khi sửa một màn hình, lần theo:

```text
route → page → feature component → hook → service → @/services/api → type → CSS
```

## Routing và page

- Khai báo route tập trung tại `src/app/router.tsx`; page lazy-load qua `lazyRoute(...)`.
- Route cần đăng nhập nằm dưới `ProtectedRoute`; route cần quyền dùng `PermissionRoute permissions={[PERMISSIONS.x]}`.
- Dùng `ROUTES`, `ROUTE_PATTERNS` và `paths.*()` trong `src/constants/routes.ts`; không lặp chuỗi route.
- Page dùng default export (cho lazy route); mọi component/layout khác dùng named export.
- Khi redirect sau đăng nhập, giữ intended destination từ router state (`useRedirectAfterAuth`).
- Không tạo link đến route chưa đăng ký mà không bổ sung xử lý route tương ứng.

## Components, UI và styling

- **Quy chuẩn Design System (`STYLE_GUIDE.md`)**: Toàn bộ UI tuân thủ hướng dẫn chi tiết tại `STYLE_GUIDE.md`. Button, form control (`Input`, `SelectTrigger`, `Textarea`, `NumberInput`, `ColorInput`), `Card`, `Badge` và ảnh UI bo **`rounded-lg`** (8px, `--radius: 0.5rem`) ở mọi kích thước, kích thước mặc định **`md`** (`h-9` / 36px). Không ghi đè bo góc hay màu của Button bằng className. Form control dùng nền token **`bg-field`** (trắng ở theme sáng, navy ở theme tối) và viền `border-input`; không override bằng `bg-white`/`dark:bg-[#...]`.
- **Form field luôn có nhãn**: Dùng prop `label` (kèm `hint`, `error`, `required`, `labelPlacement`) của control hoặc `FormField` cho control tuỳ biến/nhóm control. Chỉ dùng `aria-label` khi ngữ cảnh đã có nhãn hiển thị rõ (ví dụ ô tìm kiếm dưới tiêu đề panel sidebar).
- **Ưu tiên shadcn/ui và Tailwind CSS**: Khi dựng giao diện mới hoặc refactor/sửa đổi UI hiện có, luôn ưu tiên sử dụng các component của **shadcn/ui** và utility classes của **Tailwind CSS**. Tuyệt đối không viết thẻ `<button>` trần với inline class rời rạc mà luôn sử dụng `<Button>` từ `@/common/components/ui/button`.
- **Tái sử dụng UI primitives**: Sử dụng và mở rộng các component trong `src/common/components/ui/` (`Button`, `Badge`, `Chip`, `Input`, `Label`, `FormField`, `Textarea`, `Select`, `NumberInput`, `ColorInput`, `Card`, `Dialog`, `AlertDialog`, v.v.). Khi cần primitive mới, thêm theo chuẩn shadcn/ui (`components.json` đã trỏ alias về `@/common/components/ui` và `@/utils/cn`).
- **Styling với Tailwind CSS**:
  - Sử dụng Tailwind CSS classes kết hợp design tokens/CSS variables trong `src/styles/globals.css` (như `bg-background`, `text-foreground`, `bg-primary`, `border-border`, `text-muted-foreground`, `ring-ring`, v.v.).
  - Hạn chế tối đa CSS thủ công trong file `.css` hoặc inline style, trừ canvas/animation SCADA đặc thù.
- Component feature-specific ở trong feature; chỉ đưa vào `src/common/components` khi nhiều feature dùng.
- Dùng semantic HTML. Control tương tác phải có keyboard behavior và accessible name phù hợp.
- Icon-only button cần nội dung, `aria-label` hoặc label liên kết.
- **Bấm là hiện ngay**: Mọi thao tác mở trang, dialog, popup, sheet hoặc panel phải hiển thị khung giao diện (header, nút đóng, layout) ngay lập tức; phần đang tải (chunk lazy, dữ liệu API, thư viện nặng như Monaco) hiển thị fallback như `Loader2`/skeleton/thông báo loading, hoặc control thay thế dùng được (ví dụ textarea trước khi Monaco tải xong). Không dùng `<Suspense fallback={null}>` hay chờ tải xong mới render dialog. Chỉ lazy phần nặng bên trong, không lazy cả dialog; nếu lazy thì preload khi trình duyệt rảnh hoặc khi hover.
- Lỗi động dùng `role="alert"` (ví dụ `FormErrorAlert`) khi cần thông báo ngay.
- Khi sửa layout, kiểm tra các breakpoint hiện có ở `900px` và `600px` nếu màn hình bị ảnh hưởng.

## TypeScript và file conventions

- TypeScript `strict`. Dùng `import type` cho import chỉ dùng làm type.
- Tránh `any`; dùng type cụ thể hoặc `unknown` kèm narrowing. Không thêm `@ts-ignore`, `@ts-nocheck` hoặc tắt compiler check.
- Naming: component `PascalCase.tsx`; hook `useX.ts`; `x.service.ts`, `x.schema.ts`, `x.mapper.ts`, `x.types.ts`, `x.utils.ts`, `x.constants.ts`, `x.store.ts`; query key `<feature>.keys.ts`; test `*.test.ts(x)` cạnh file được test.
- Barrel `features/<feature>/index.ts` chỉ export API không phải UI (types, services, hooks, schemas, utils, constants, keys). Import component theo đường dẫn file. Import chéo feature qua module con (ví dụ `@/features/projects/types`) để tránh vòng import.
- Lazy component dùng named export: `lazy(() => import('./X').then((module) => ({ default: module.X })))`.
- Alias `@/*` ánh xạ tới `src/*` trong cả `tsconfig.json` và `vite.config.ts`; giữ hai cấu hình đồng bộ.
- Không tạo type trùng lặp nếu type phù hợp đã có trong feature hoặc `src/types/`.
- ESLint `react-refresh/only-export-components`: file component chỉ export component; đặt hằng/hàm dùng chung vào file `*.constants.ts`/`*.utils.ts` riêng. Biến lazy trong router đặt tên camelCase.

## Kích thước file và tách logic/giao diện

- Mỗi file source tối đa **500 dòng** (không tính dòng trống và comment). ESLint `max-lines` cảnh báo; vì `npm run lint` chạy `--max-warnings=0` nên vượt giới hạn là lint fail. Không áp dụng cho test, `src/i18n/locales/**` và `src/features/*/content/**`.
- Component chỉ lo render và nối event. State phức tạp, effect, gọi API, xử lý gesture/kéo thả đưa vào custom hook `useX.ts` trong `hooks/` của feature; hàm thuần (tính toán, mapping, validate) đưa vào `*.utils.ts`.
- Component nhiều section/tab/widget: mỗi phần một file con, file cha chỉ ghép lại. Không gom nhiều widget hoặc nhiều section inspector vào một file.
- Khi file đang sửa tiến gần 500 dòng, tách trước rồi mới thêm tính năng.
- `LEGACY_LONG_FILES` trong `eslint.config.js` là danh sách file cũ đang vượt giới hạn, chờ tách. Tách xong file nào thì xóa khỏi danh sách; **không thêm file mới vào danh sách**.

## State và data flow

- Server state: TanStack Query là source of truth. Không sao chép server state sang local state trừ khi cần draft chỉnh sửa riêng.
- Client state dùng chung: Zustand. Auth của designer dùng duy nhất `useAuthStore` (`providers/auth/authStore.ts`); theme dùng `themeStore`. Không tạo auth store thứ hai. Ngoại lệ duy nhất: phiên tài khoản runtime của dự án nằm ở `features/runtime/stores/runtime-session.store.ts` và chỉ đi qua `runtimeRequest` (`services/api/runtime-http-client.ts`); không dùng nó cho API designer.
- State chỉ thuộc một component/form đơn giản: `useState`.
- Subscribe Zustand bằng selector hẹp hoặc `useShallow`; trong event handler đọc `store.getState()` thay vì subscribe.
- Persistence đi qua `storage`/`STORAGE_KEYS` trong `src/utils/storage.ts`; không truy cập `localStorage` rải rác.

## Forms

- Mỗi form có schema Zod trong `schemas/*.schema.ts`; dùng helper `requiredText`, `optionalText`, `secretText`, `integerInRange` (`src/utils/schema.utils.ts`).
- Message lỗi của schema là i18n key qua `validationMessage(...)` (`src/i18n/validation.ts`); component hiển thị bằng `useFieldError`/`translateValidationMessage`.
- `useForm({ resolver: zodResolver(schema) })`; đọc giá trị bằng `useWatch` (không dùng `watch()`), control tuỳ biến dùng `Controller` với render prop.
- Mapper `toXPayload(values)` chuyển form values sang DTO của backend (trim, bỏ field rỗng, giữ chuỗi rỗng khi người dùng cố ý xóa giá trị).
- Lỗi server hiển thị inline bằng `FormErrorAlert`; toast chỉ cho thông báo kết quả.

## API và authentication

- Mọi request đến backend đi qua `api`/`httpClient` trong `@/services/api` (dùng trong `features/*/services`). Page/component không gọi `fetch` hoặc service trực tiếp (ngoại lệ hiện có: `DesignerPage` tải screen rồi widgets bằng `queryClient.fetchQuery`, `staleTime: 0`, để editor luôn mở từ dữ liệu mới).
- Mọi server state và API call từ React đi qua hook TanStack Query theo domain (`useQuery` để đọc, `useMutation` để ghi), đặt trong `features/<feature>/hooks`.
- Query key lấy từ factory `<feature>.keys.ts` (ví dụ `projectKeys.detail(id)`); không viết key thủ công. Sau mutation, `setQueryData` và/hoặc `invalidateQueries` đúng phạm vi bị ảnh hưởng.
- Truyền `signal` của TanStack Query xuống service để hủy request.
- Giữ prefix `/api` ở base URL; service chỉ truyền path của resource. Dùng `withQuery(path, params)` cho query string.
- Client gửi bearer access token và `credentials: 'include'` để refresh cookie `HttpOnly` hoạt động. Access token chỉ ở memory trong `useAuthStore`; không lưu vào `localStorage` hoặc log token.
- Khi gặp `401`, client dùng một refresh promise duy nhất cho các request đồng thời, không retry auth endpoint. Refresh bị abort không đăng xuất; refresh thất bại ném `ApiError` code `SESSION_EXPIRED`. Response của phiên cũ (sau logout/đổi phiên) bị bỏ qua.
- Đăng nhập/đăng xuất đi qua `establishSession`/`endSession` (`providers/auth/session.ts`), cả hai đều xóa query cache.
- Chuẩn hóa lỗi bằng `ApiError`/`getErrorMessage(error, fallback)`; lỗi mạng thành `errors.network`. Không nuốt lỗi hoặc để loading state treo.
- Khi API contract thay đổi, cập nhật service, request/response types, mapper và UI consumer trong cùng thay đổi.

## Designer và widgets

- Shape widget trên canvas: `DesignerWidget` trong `src/features/widgets/types/widget.types.ts`; type của designer trong `src/features/designer/types/`.
- `src/features/widgets/components/widget-registry.ts` ánh xạ widget type sang renderer; `WidgetRenderer`/`RuntimeWidgetCanvas` dùng chung cho designer, preview và runtime.
- Palette mặc định: `src/features/designer/constants/palette.constants.ts`. Text khởi tạo của widget mới được dịch lúc chèn bằng `localizeWidgetDefaults` (key `widgets.defaults.<TYPE>.<field>`).
- Designer store là Zustand vanilla store tạo riêng cho từng màn hình: `DesignerProvider` (tạo trong `DesignerScreenLoader` có key theo `screenId`), `useDesignerStore(selector)`, `useDesignerActions()`, `useDesignerStoreApi()`. Logic chuyển trạng thái nằm trong reducer thuần `designer.reducer.ts` (undo/redo, `documentRevision` tăng cả khi load); selector dùng chung trong `designer.selectors.ts`.
- Autosave (`useDesignerAutosave`) chỉ đánh dấu đã lưu khi revision của bản lưu còn khớp; mỗi lần lưu gửi `expectedVersion` (designVersion), `409 DESIGN_VERSION_CONFLICT` dừng autosave (`saveConflict`) tới khi tải lại, hoặc tự rebase khi đang cộng tác. Không bỏ qua cơ chế này.
- Khi thêm widget type, kiểm tra đồng bộ type, palette, registry, renderer, property panel, key i18n (`designer.palette.items.<TYPE>`, `widgets.defaults.<TYPE>.*`) và API/database contract liên quan.
- Giữ rõ đơn vị và hệ tọa độ của `x`, `y`, `width`, `height`; không trộn pixel, tỷ lệ hoặc phần trăm mà không cập nhật toàn bộ consumer.

## i18n

- Mọi text hiển thị (label, placeholder, `aria-label`, `title`, toast, lỗi, text mặc định của widget) đi qua `t()`; không hard-code chuỗi hiển thị.
- `src/i18n/locales/vi.ts` là nguồn; `en.ts` và `zh.ts` có type `TranslationResource` nên phải đủ key như `vi`. Thêm key cho cả ba ngôn ngữ trong cùng thay đổi.
- Chuỗi có markup dùng `<Trans components={{ ... }}>`; số/ngày dùng `Intl` theo ngôn ngữ hiện tại (`formatDateParts`, `formatRelativeTime` trong `src/utils/date.utils.ts`).
- Ngoại lệ được phép: tên thương hiệu/sản phẩm (Fine Designer, PostgreSQL, Redis), tên ngôn ngữ bản địa, mã kỹ thuật (giao thức, mã quyền, phím tắt).
- Nội dung widget do người dùng nhập là dữ liệu dự án; bản dịch của nó đi qua tính năng localization của dự án, không qua locale của app.

## Tests

- Vitest + jsdom; cấu hình tại `vitest.config.ts`, setup tại `src/test/setup.ts` (ngôn ngữ test mặc định `vi`).
- Dùng `renderWithProviders`, `renderHookWithProviders`, `createTestQueryClient` và `deferred` trong `src/test/render.tsx`.
- Mock service của feature (`vi.mock('../services')`) thay vì gọi mạng; test hành vi (payload, cache invalidation, thứ tự response, lỗi) thay vì chi tiết render.
- Bug fix và behavior mới cần test hồi quy đặt cạnh code.

## Verification

- Sau mỗi thay đổi code: `npm run validate` và `npm test`.
- **Luôn chạy `npm run build` sau mỗi lần sửa**, kể cả thay đổi nhỏ (text, style, locale). `dist/` đang được host ra link ngoài qua Cloudflare, nên không build lại thì bản host không cập nhật.
  - Build ngay trong thư mục `designer-web/` này để ghi đè `dist/`; không build ở bản sao hay thư mục khác.
  - Nếu sửa phần runtime (`src/runtime/`, `RuntimeWidgetCanvas`, renderer widget) thì chạy thêm `npm run build:runtime`.
  - Build lỗi: sửa tới khi pass. Nếu không chạy được build (ví dụ `node_modules` cài cho hệ điều hành khác, lỗi esbuild sai platform), báo rõ cho người dùng để họ build trên máy, không tuyên bố đã cập nhật bản host.
  - Khi bàn giao, ghi rõ đã build lúc nào và kết quả (pass/lỗi).
- Kiểm tra thủ công route và trạng thái bị ảnh hưởng khi thay đổi navigation, auth hoặc form.
- Với thay đổi responsive, kiểm tra desktop và các breakpoint liên quan.
- Với auth/API, kiểm tra success, validation error, unauthorized/expired session và network error khi phạm vi cho phép.
- Không tuyên bố đã kiểm tra một bước nếu chưa chạy được; nói rõ bước nào chưa chạy và lý do.
