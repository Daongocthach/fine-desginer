# AGENTS.md — FINE Designer Web

Hướng dẫn này áp dụng cho toàn bộ `designer-web/` và bổ sung cho `../AGENTS.md`.

## Product và stack hiện tại

Frontend cung cấp đăng nhập, quản lý dự án, màn hình thiết kế HMI và preview.

- React 19, React DOM 19, TypeScript 5.9 và Vite 7.
- React Router DOM 7, TanStack React Query 5 và i18next/react-i18next.
- Tailwind CSS 4, shadcn/ui primitives, class-variance-authority, clsx và tailwind-merge.
- Fetch API qua client dùng chung; Lucide React cho icon.
- npm với `package-lock.json`.

Source hiện chưa cấu hình Zustand, Axios, form library hoặc test runner. ESLint và Prettier được dùng cho validation. Không giới thiệu thêm dependency/kiến trúc nếu thay đổi không thực sự cần chúng.

`tsconfig.json` hiện có `strict: false`. Vẫn viết code type-safe, nhưng không mô tả dự án là TypeScript strict khi cấu hình chưa thay đổi.

## Source of truth

1. Dùng npm trong package này; không tạo lockfile của pnpm, Yarn hoặc Bun.
2. Đọc target page/feature và các file lân cận trước khi sao chép pattern.
3. Cấu hình và source hiện tại được ưu tiên hơn README nếu chúng không khớp.
4. Một số store/hook/designer behavior còn là stub. Không xem placeholder là kiến trúc hoàn chỉnh và không mở rộng nó một cách mù quáng.
5. Không sửa `dist/`, `node_modules/` hoặc `tsconfig.tsbuildinfo`.

## Commands

Chạy trong `designer-web/`:

```bash
npm install
npm run dev
npm run build
npm run preview
npm run type-check
npm run lint
npm run lint:fix
npm run format
npm run format:check
npm run validate
```

- Dev server mặc định: `http://localhost:5173`.
- API base URL lấy từ `VITE_API_URL`, fallback hiện tại là `http://localhost:3000/api`.
- Package hiện chưa có test runner. Không tuyên bố đã chạy test nếu script chưa tồn tại.
- Sau mỗi thay đổi code, chạy `npm run validate`; chạy thêm `npm run build` khi thay đổi ảnh hưởng bundle hoặc trước khi bàn giao tính năng.
- `npm run lint:fix` và `npm run format` ghi lại file; kiểm tra phạm vi thay đổi sau khi chạy.

## Kiến trúc source

```text
src/main.tsx                         entry point
src/app/router.tsx                   route definitions và protected routes
src/app/providers.tsx                application providers
src/pages/                           page ở cấp route
src/layouts/                         shell/layout của page
src/features/<feature>/              UI, hook, store và type theo domain
src/components/ui/                   UI primitives dùng chung
src/components/feedback/             loading/error/empty states
src/components/navigation/           navigation dùng chung
src/api/http-client.ts               HTTP, bearer token và refresh flow
src/api/*.api.ts                     API wrappers theo resource
src/constants/                       route, permission và widget constants
src/types/                           type dùng xuyên feature
src/hooks/                           hook dùng xuyên feature
src/utils/                           helper thuần
src/styles/                          CSS toàn cục và theo màn hình
```

Khi sửa một màn hình, lần theo:

```text
route → page → layout/component → hook/store → API wrapper → shared type → CSS
```

## Routing và page

- Khai báo route tập trung tại `src/app/router.tsx`.
- Route cần đăng nhập phải nằm dưới `ProtectedRoute` trừ khi nghiệp vụ yêu cầu public rõ ràng.
- Dùng `src/constants/routes.ts` khi route đã có constant; tránh tạo thêm chuỗi route lặp lại.
- Page hiện dùng default export. Giữ pattern của file lân cận.
- Khi redirect sau đăng nhập, giữ intended destination từ router state.
- Không tạo link đến route chưa đăng ký mà không bổ sung xử lý route tương ứng.

## Components, UI và styling

- **Quy chuẩn Design System (`STYLE_GUIDE.md`)**: Toàn bộ UI tuân thủ hướng dẫn chi tiết tại `STYLE_GUIDE.md`. Button và form control (`Input`, `SelectTrigger`, `Textarea`, `NumberInput`, `ColorInput`) bo **`rounded-xl`**, kích thước mặc định **`md`** (`h-9` / 36px); control nhỏ `h-7` dùng `rounded-lg`. Form control dùng nền token **`bg-field`** (trắng ở theme sáng, navy ở theme tối) và viền `border-input`; không override bằng `bg-white`/`dark:bg-[#...]`.
- **Form field luôn có nhãn**: Dùng prop `label` (kèm `hint`, `error`, `required`, `labelPlacement`) của control hoặc `FormField` cho control tuỳ biến/nhóm control. Chỉ dùng `aria-label` khi ngữ cảnh đã có nhãn hiển thị rõ (ví dụ ô tìm kiếm dưới tiêu đề panel sidebar).
- **Ưu tiên shadcn/ui và Tailwind CSS**: Khi dựng giao diện mới hoặc refactor/sửa đổi UI hiện có, luôn ưu tiên sử dụng các component của **shadcn/ui** và utility classes của **Tailwind CSS**. Tuyệt đối không viết thẻ `<button>` trần với inline class rời rạc mà luôn sử dụng `<Button>` từ `@/components/ui/button`.
- **Tái sử dụng UI primitives**: Sử dụng và mở rộng các component trong `src/components/ui/` (`Button`, `Badge`, `Chip`, `Input`, `Label`, `FormField`, `Textarea`, `Select`, `NumberInput`, `ColorInput`, `Card`, `Dialog`, v.v.). Khi cần UI primitive mới, hãy khởi tạo/bổ sung component theo chuẩn shadcn/ui (đã cấu hình qua `components.json`).
- **Styling với Tailwind CSS**:
  - Sử dụng Tailwind CSS classes kết hợp design tokens/CSS variables đã định nghĩa trong `src/styles/globals.css` (như `bg-background`, `text-foreground`, `bg-primary`, `border-border`, `text-muted-foreground`, `ring-ring`, v.v.).
  - Hạn chế tối đa viết CSS thủ công trong file `.css` hoặc inline style, trừ trường hợp canvas/animation SCADA đặc thù.
- Component feature-specific ở trong feature; chỉ đưa vào shared khi thực sự được nhiều feature dùng.
- Dùng semantic HTML. Control tương tác phải có keyboard behavior và accessible name phù hợp.
- Icon-only button cần nội dung, `aria-label` hoặc label liên kết.
- Lỗi động nên có semantics phù hợp như `role="alert"` khi cần thông báo ngay.
- Tái sử dụng class/pattern hiện có; tránh inline style cho giá trị tĩnh và không reformat CSS không liên quan.
- Khi sửa layout, kiểm tra các breakpoint hiện có ở `900px` và `600px` nếu màn hình bị ảnh hưởng.

## TypeScript và file conventions

- Dùng `import type` cho import chỉ dùng làm type.
- Tránh `any`; dùng type cụ thể hoặc `unknown` kèm narrowing.
- Không thêm `@ts-ignore`, `@ts-nocheck` hoặc tắt compiler check để che lỗi.
- Giữ naming hiện có: component PascalCase, hook `useX`, domain type `*.types.ts`, API wrapper `*.api.ts`, store `*.store.ts`.
- Alias `@/*` ánh xạ tới `src/*` trong cả TypeScript và Vite. Giữ hai cấu hình đồng bộ khi thay đổi alias.
- Không tạo type trùng lặp nếu type phù hợp đã tồn tại trong feature hoặc `src/types/`.

## State và data flow

- Dùng local React state cho trạng thái chỉ thuộc một component/form đơn giản.
- Dùng store hiện có khi feature đã có store phù hợp; không tạo auth store thứ hai.
- Kiểm tra tính reactive trước khi dựa vào các object store hiện tại. Một số store mới chỉ là object/stub và thay đổi property không tự làm React render lại.
- Không thêm state library chỉ để giải quyết một state cục bộ nhỏ.
- Persistence phải đi qua helper trong `src/utils/storage.ts` thay vì truy cập storage rải rác.

## API và authentication

- Tất cả request đến backend chính phải đi qua `src/api/http-client.ts` hoặc wrapper trong `src/api/`.
- Không gọi `fetch` trực tiếp trong page/component nếu endpoint có thể đặt trong API layer.
- Mọi server state và API call từ React phải đi qua hook TanStack Query riêng theo domain (`useQuery` cho đọc dữ liệu, `useMutation` cho thay đổi dữ liệu). Page/component không import hoặc gọi trực tiếp API wrapper.
- Đặt hook cạnh feature tương ứng, quản lý query key tập trung, invalidate hoặc cập nhật cache sau mutation. Tách loading/error/cache/refetch và logic gọi API khỏi UI; component chỉ sử dụng dữ liệu và action do hook cung cấp.
- Không sao chép server state sang local state nếu không cần draft chỉnh sửa riêng. Dùng dữ liệu trong query cache làm source of truth.
- Giữ prefix `/api` ở base URL; resource wrapper chỉ truyền path của resource.
- Client gửi bearer access token và `credentials: 'include'` để refresh cookie hoạt động.
- Access token hiện được giữ trong memory bởi `authStore`; không chuyển token sang `localStorage` hoặc log token.
- Khi gặp `401`, client dùng single in-flight refresh promise. Không tạo refresh loop hoặc retry auth endpoint.
- Chuẩn hóa lỗi thành thông báo có thể hiển thị; không nuốt lỗi hoặc để loading state treo.
- Khi API contract thay đổi, cập nhật wrapper, request/response types và UI consumer trong cùng thay đổi.

## Designer và widgets

- `src/features/designer/designer.types.ts` định nghĩa shape cơ bản của widget trên canvas.
- `src/features/widgets/registry/widget-registry.ts` ánh xạ widget type sang renderer.
- Khi thêm widget type, kiểm tra đồng bộ type union, constants, registry, renderer, library UI và API/database contract liên quan.
- Giữ rõ đơn vị và hệ tọa độ của `x`, `y`, `width`, `height`; không trộn pixel, tỷ lệ hoặc phần trăm mà không cập nhật toàn bộ consumer.
- Các hook drag/history/selection có thể chưa hoàn chỉnh; đọc implementation trước khi dựa vào behavior của chúng.

## Verification

- Sau mỗi thay đổi code: chạy `npm run validate`.
- Với tính năng hoặc thay đổi ảnh hưởng bundle: chạy thêm `npm run build`.
- Kiểm tra thủ công route và trạng thái bị ảnh hưởng khi thay đổi navigation, auth hoặc form.
- Với thay đổi responsive, kiểm tra desktop và các breakpoint liên quan.
- Với auth/API, kiểm tra success, validation error, unauthorized/expired session và network error khi phạm vi cho phép.
- Khi bổ sung test tooling, phải thêm script rõ ràng và không tạo cấu hình rộng ngoài phạm vi công việc.
