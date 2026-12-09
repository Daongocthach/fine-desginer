# Design system FineDesign

Áp dụng cho UI app trong `designer-web`. Nguồn thực tế: `src/common/components/ui/`, `src/styles/globals.css`, `src/styles/designer.css` và [AGENTS.md](AGENTS.md). Nội dung người dùng thiết kế trên canvas có cấu hình riêng.

## Component và token

Ưu tiên shadcn/ui/Radix primitives có sẵn cùng Tailwind CSS. Dùng `Button`, `Input`, `Select`, `Textarea`, `NumberInput`, `ColorInput`, `Dialog`, `AlertDialog`, `Card`, `Badge`, `Chip` thay vì dựng lại tương tác bằng thẻ HTML và class rời rạc. `cn()` nằm tại `@/utils/cn`.

Panel chi tiết chỉ đọc (Tag Manager, OPC UA, Modbus) dùng `DetailSection`, `DetailList` và `DetailBadge` trong `@/common/components/ui/detail-list`: tiêu đề section `text-sm font-semibold` (không viết hoa), danh sách nhãn/giá trị trong khung `rounded-xl`, badge kiểu dữ liệu `neutral` trong bảng và `primary` ở phần chi tiết. Tiêu đề cột bảng dùng chữ thường `text-xs font-medium`.

Dùng các token `bg-background`, `text-foreground`, `bg-primary`, `border-border`, `text-muted-foreground`, `ring-ring`. Form control dùng `bg-field`, `bg-field-hover`, `border-input`; tránh gán màu trắng/navy riêng làm mất đồng bộ theme.

Màu trạng thái dùng token `destructive`, `success`, `warning`, `info` (mỗi token có `-foreground`). Nền nhạt viết `bg-success/10 border-success/25 text-success`; ưu tiên `Badge` variant `destructive`/`active`/`warning`/`info`/`offline`. Không dùng màu palette Tailwind (`bg-slate-*`, `text-blue-*`…), màu hex tuỳ ý (`bg-[#...]`) hay `white` trong UI app; cặp `x dark:y` thay bằng một token. Widget trên canvas (nội dung HMI) dùng token `hmi-*`, không dùng biến thể `dark:`.

Chữ: font sans là Inter, mono là JetBrains Mono (`font-mono`, `var(--font-mono)`), đều đóng gói sẵn. Thang cỡ chữ: `text-3xs` 10px, `text-2xs` 11px, `text-xs` 12px, `text-sm` 14px, `text-base`, `text-lg`; không dùng `text-[Npx]`. Độ đậm: `font-medium` cho nhãn/nút, `font-semibold` cho tiêu đề, `font-bold` chỉ cho số liệu nổi bật; không dùng `font-black`, `font-extrabold`, `font-serif`.

ESLint (`no-restricted-syntax` trong `eslint.config.js`) chặn màu palette/hex/white, cỡ chữ và bo góc tuỳ ý, các font trên và thẻ `<button>` trần ngoài `common/components/ui`.

Bo góc dùng class Tailwind (`rounded-*`), không dùng giá trị tùy ý như `rounded-[8px]`. Phong cách app là **hiện đại tối giản** (kiểu Linear/Vercel): card, popover và ô nhập dùng chung một màu (trắng ở theme sáng, đen `#0a0a0b` ở theme tối), các khối tách nhau bằng viền mảnh; riêng vùng nội dung của trang dashboard (`DashboardLayout`) nằm trên nền `bg-page` xám rất nhạt để card trắng (`shadow-sm`) nổi lên, còn Designer, dialog và sidebar giữ `bg-background`; không tô xám panel, card, hàng tiêu đề bảng hay ô nhập (xám `muted`/`accent`/`secondary` chỉ cho hover, mục đang chọn, chip nhỏ). Không bóng đổ trên control; một màu nhấn chàm (`primary`) cho thao tác và lựa chọn. Token `--radius` trong `src/styles/globals.css` là `0.5rem`, thang bo góc: `rounded-sm` 4px, `rounded-md` 6px, `rounded-lg` 8px, `rounded-xl` 10px, `rounded-2xl` 12px. Widget HMI trong `.hmi-theme` ghim `--radius: 0.5rem` riêng.

| Thành phần                                         | Bo góc                       |
| -------------------------------------------------- | ---------------------------- |
| Button, Input, Select, Textarea, NumberInput, Card | rounded-lg (8px)             |
| Badge (`Badge`, `DetailBadge`)                     | rounded-lg (8px); badge trạng thái (`StatusBadge`, `shape="pill"`) bo tròn hẳn |
| Ảnh UI (thumbnail, preview, ô ảnh đính kèm)        | rounded-lg (8px)             |
| Dialog, AlertDialog                                | rounded-2xl                  |
| Dropdown/select content                            | rounded-xl; item rounded-lg  |
| Chip                                               | rounded-lg (size `lg`: rounded-xl) hoặc pill |

Ảnh nằm trong Button hoặc khung `overflow-hidden` nhận bo góc của khung, không cần class riêng. Icon/ảnh nhỏ (≤ 24px) có thể dùng `rounded-md`.

## Button

Import từ `@/common/components/ui/button`. Variant: default, secondary, outline, ghost, destructive, link. Default variant là primary; default size là 36 px.

| Size               | Kích thước     |
| ------------------ | -------------- |
| xs / icon-xs       | h-7 / 28 × 28  |
| sm / icon-sm       | h-8 / 32 × 32  |
| md, default / icon | h-9 / 36 × 36  |
| lg / icon-lg       | h-10 / 40 × 40 |

Button có chữ đặt icon Lucide trước chữ (`size={14}`, `aria-hidden`), giúp nhận ra hành động nhanh. Nút chỉ có icon phải có accessible name qua aria-label hoặc nội dung đọc được. Dùng disabled khi hành động không khả dụng; hiển thị pending khi mutation đang chạy. `asChild` hỗ trợ phối hợp với link mà không lồng button bên trong link.

## Form control

Các control hỗ trợ label, hint, error, required, labelPlacement, containerClassName và labelClassName. Label mặc định nằm trên; labelPlacement left dành cho hàng control. Input hỗ trợ startIcon. Đặt label của Select trên SelectTrigger.

Label chỉ có chữ, không đặt icon trước label (`Label`, prop `label`, nhãn checkbox/switch, `INSPECTOR_LABEL_CLASS`). Icon dành cho Button; `<label>` bọc control và trông như nút (ví dụ nút mở bộ chọn màu hệ thống) theo quy tắc Button.

```tsx
<Input label={t('common.searchLabel')} value={query} onChange={(event) => setQuery(event.target.value)} />
```

Ví dụ trên giả định component có `t`, `query`, `setQuery`. Chuỗi hiển thị phải qua i18n, không sao chép literal tiếng Việt vào JSX.

Dùng `FormField` cho control tùy biến hoặc nhóm control. Có htmlFor thì label liên kết trực tiếp; không có thì group dùng aria-labelledby. Control không có label hiển thị chỉ phù hợp khi đã có ngữ cảnh rõ và vẫn cần accessible name. SelectItem không dùng value rỗng; Select dùng value rỗng để hiển thị placeholder.

Prop error cung cấp trạng thái invalid và thông báo field. Lỗi server của form dùng FormErrorAlert; toast dùng cho kết quả thao tác. Zod schema trả key dịch, form dùng React Hook Form và resolver; đọc field qua useWatch.

## Bố cục, trạng thái và theme

Khung dashboard (`DashboardLayout`): header và sidebar cao 48px, sidebar 240px thu gọn được thành thanh icon 56px (nhớ theo trình duyệt), ô tìm kiếm trên header mở bảng lệnh Ctrl/Cmd+K (`CommandPalette`). Mục điều hướng mới thêm vào `useDashboardNavSections` để sidebar và bảng lệnh luôn khớp.

Form/toolbar/dialog mặc định h-9; sidebar và inspector dày đặc có thể dùng h-8, text-xs. Mọi kích thước Button, Input, Select, Textarea, Card và Badge đều bo rounded-lg (8px): không ghi đè bằng rounded-md/xl/2xl, `rounded-[...]` hay màu riêng (bg-blue-*, text-white) trên Button; chọn variant/size thay vì className. Ngoại lệ: rounded-none/-l/-r cho nhóm nút liền nhau, rounded-full cho avatar và tay nắm trên canvas. Tránh thay toàn bộ kích thước mặc định chỉ để giải quyết một layout cục bộ.

Dùng LoadingState, EmptyState, ErrorBanner, RouteFallback và data-table primitives có sẵn. Kiểm tra loading, empty, error, disabled, focus và selected; không chỉ kiểm tra dữ liệu thành công. Giữ focus ring và keyboard behavior của Radix.

Khối tùy biến giống field dùng nền/viền field chung. Textarea nằm trong composer đã có bề mặt có thể bỏ nền/viền riêng và dùng focus-within ở wrapper; vẫn giữ nhãn truy cập.

UI theo theme provider; không đọc localStorage trực tiếp ở từng component. Layout cần kiểm tra desktop và các breakpoint hiện hữu 900/600 px nếu bị ảnh hưởng. Geometry, resize, transform và animation SCADA có thể dùng inline style khi cần dữ liệu động; UI form thông thường ưu tiên Tailwind.

## Quy tắc mở rộng

Component chỉ dùng ở một feature nằm trong feature đó. Primitive tái sử dụng đặt ở common/components/ui với tên file kebab-case. Giữ typed props và import type; không thêm kiểu any để tránh sửa contract.

Khi thêm widget, đồng bộ type, palette, registry, property panel, binding/action, locale và contract backend. Khi sửa UI, chạy các kiểm tra trong [AGENTS.md](AGENTS.md) và kiểm tra trạng thái tương tác liên quan.

## Trình thiết kế (editor chrome)

Hướng Material Design 3 cho khung trình thiết kế (`src/features/designer/`, `src/layouts/DesignerLayout.tsx`): giao diện sạch, gọn, canvas là trọng tâm. Dùng viền mảnh và bề mặt tông nhạt thay cho bóng đổ; màu primary chỉ dành cho trạng thái chọn/active. Không thêm gradient, icon trang trí lớn, bóng đổ trên mọi khối hay khoảng trống thừa trong panel thuộc tính. Phần này ánh xạ đặc tả vào token/class sẵn có; không viết hex hay `rounded-[...]` trong component.

### Màu (theme sáng, `globals.css`)

| Vai trò M3 | Token | Giá trị |
| --- | --- | --- |
| Primary / On primary | `primary` / `primary-foreground` | `#5b5fd6` / `#ffffff` |
| Primary container (nền mục chọn) | `bg-primary/8` – `bg-primary/10` | ≈ `#f0f0fc` |
| Background (vùng làm việc) | `background` | `#ffffff` |
| Surface (header, menu, sidebar, card, popover, ô nhập) | `card`, `popover`, `field` | `#ffffff` (trùng `background`) |
| Surface container (canvas workspace, chip, thumbnail) | `muted`, `secondary` | `#f3f4f6`, `#f1f2f4` |
| Surface container high (hover, mục sidebar active) | `accent` | `#eceef1` |
| On surface / On surface variant | `foreground` / `muted-foreground` | `#111214` / `#62666d` |
| Outline (viền input) | `input` | `#d6d9de` |
| Outline variant (viền panel, card, divider) | `border` | `#e4e6ea` |
| Ruler, status bar | `field-hover` | `#fafafa` |
| Error | `destructive` | `#c62828` |
| Success / Warning | `success` / `warning` | `#1b7f3b` / `#a85a00` |

Success và warning đậm hơn bảng M3 gốc (`#16a34a`, `#d97706`) một bậc để chữ `text-success`/`text-warning` trên nền trắng đạt tương phản AA. Theme tối: `background`/`card`/`popover`/`field` cùng `#0a0a0b`, `border` là trắng 10%, `primary` `#5e6ad2`; nội dung canvas dùng `hmi-*`, không theo theme app.

### Chữ

Font Inter (đã đóng gói). Trong trình thiết kế `<html>` có class `designer-type-scale`: `text-3xs` 11px, `text-2xs` 12px, `text-xs` 13px, `text-sm`/`text-base` 14px, `text-lg` 16px. Chữ mặc định 13px, tiêu đề dialog 16px; popup, tooltip và menu qua portal dùng cùng thang chữ. Canvas và preview HMI trả về thang runtime. Không tăng cỡ chữ riêng cho editor khi thêm màn hình hay popup. Vì vậy:

| Thành phần | Class |
| --- | --- |
| Tên dự án | `text-base font-semibold` |
| Tiêu đề panel | `text-sm`–`text-base font-semibold` |
| Nhãn menu điều hướng | `text-xs font-medium` |
| Tiêu đề group inspector, tên widget, tab inspector | `text-sm font-semibold` |
| Nhãn thuộc tính | `INSPECTOR_LABEL_CLASS` (`text-2xs font-medium`) |
| Chữ trong input | `text-xs` |
| Status bar | `text-xs` |
| Hint, kích thước template | `text-2xs` |

### Bố cục

```text
Header 56px (h-14)            ← back · logo · dự án > màn hình | Simulator · lưu · avatar · menu
Menu điều hướng 48px (h-12)   ← cuộn ngang khi thiếu chỗ, mũi tên chỉ hiện khi tràn
Panel trái 320px | Canvas (co giãn) | Inspector phải 340px   ← kéo đổi rộng, cuộn độc lập, thu gọn được
Status bar 56px (h-14)
```

- Header và menu nền `bg-card`, ngăn bằng `border-b border-border`, không bóng đổ. Icon button 36px (`size="icon"`), icon 16–18px; nút ghost chỉ có nền khi hover.
- Mục menu: `Button variant="ghost"` cao 36px, icon 16px. Mục active: chữ/icon `text-primary`, nền `bg-primary/8`, gạch dưới 2px `bg-primary` sát đáy menu, bo `rounded-b-none` (8px trên). Mục khác `text-muted-foreground`, nền trong suốt.
- Panel trái và phải nền `bg-card`, ngăn canvas bằng viền 1px, không bóng đổ. Không thêm khoảng hở giữa các vùng.

### Panel trái (màn hình, layout template, widget)

- Header panel `h-12 px-4 border-b` (tab Layout templates `h-14`, tiêu đề `text-base`): tiêu đề `text-sm font-semibold` + số đếm dùng `CountBadge`: chữ `text-2xs font-normal text-muted-foreground`, bọc ngoặc đơn `(12)`, không nền/viền.
- Ô tìm kiếm: `Input` mặc định (36px, `rounded-lg`, `startIcon`), vùng chứa `px-4 py-3 border-b`.
- Card template: hàng tên `text-sm font-semibold` + nút ⋮ (xem trước, chèn, chọn theme sáng/tối) → thumbnail `h-24` → mô tả `text-xs` → kích thước `text-2xs`. Khung `rounded-lg border border-border bg-card p-3`, không bóng; hover `border-primary/40`; đang chọn `border-primary` (có thể thêm `bg-primary/5`). Thumbnail `rounded-md bg-muted`, giữ tỉ lệ, không kéo giãn. Khoảng cách card `gap-2.5`.
- Chip lọc (nếu có): `Chip`/`Button size="xs"`, nền `bg-muted`, active `variant="default"`.

### Canvas

- Vùng làm việc `bg-muted`; bề mặt màn hình nền theo cấu hình màn hình, `border border-border shadow-md`, căn giữa khi vừa, cuộn/zoom khi lớn hơn viewport.
- Lưới nhạt, ẩn khi một ô lưới < 4px trên màn hình; bật/tắt bằng thiết lập lưới. Lưới không được lấn át widget.
- Thước `bg-background text-muted-foreground`, chữ `text-3xs`, vạch mảnh, tô nhẹ vùng toạ độ của vùng chọn.
- Vùng chọn: viền 1px `outline-primary` (bù zoom bằng `outlineWidth: 1 / zoom`), tay nắm resize vuông 8px nền `bg-primary` viền `border-background`, tay nắm xoay tròn phía trên. Container đang focus dùng viền 2px (nét đứt cho container). Không dùng viền dày hay tay nắm lớn.
- Kích thước tay nắm, độ dày viền và mọi giá trị hình học tính theo zoom bằng inline style; không đổi toạ độ/geometry widget để làm đẹp.

### Toolbar nổi và status bar

- Toolbar nổi đáy canvas: `h-14 rounded-xl border border-border bg-card px-2 shadow-md`, nút `size="icon-lg"` (40px), icon 18px, công cụ đang dùng `variant="default"`. Thứ tự: chọn · kéo · vừa màn hình | hoàn tác · làm lại | nhân bản · xoá | phím tắt · ngôn ngữ thiết kế. Nhóm công cụ ngăn bằng `h-6 w-px bg-border`. Thao tác ít dùng để trong menu.
- Status bar: `h-14 border-t border-border bg-field-hover px-5 text-xs` (điện thoại `h-9`). Thứ tự: kích thước · lưới · số widget (ngăn bằng vạch dọc) → công tắc Smart Guides, Thước (`Switch size="sm"` kèm nhãn) → nhóm zoom (`− 52% +` trong khung `h-9 rounded-lg border bg-card`, phần trăm `text-sm font-semibold tabular-nums`) → nút vừa màn hình (`variant="outline" size="icon"`).

### Inspector phải

- Tab Thiết kế/Dữ liệu/Lớp: cao 40px (`h-10`), chữ `text-xs`, chia đều, chữ giữa; active `text-primary` + gạch dưới 2px; còn lại `text-muted-foreground`.
- Header đối tượng chọn `min-h-12 px-3 border-b bg-card`, một hàng: icon loại widget trong ô tròn `size-8 bg-primary/10` (tooltip là loại), tên `text-sm font-semibold` (sửa tại chỗ; loại widget chỉ hiện kèm khi widget có tên riêng), hiện/ẩn, khoá, menu thêm là nút tròn nền xám 28px (`rounded-full bg-muted`, cách nhau 6px).
- Kiểu panel thông tin Zalo: các section là khối trắng full chiều ngang trên nền `bg-page`, cách nhau dải xám 8px (`InspectorCardList flat` / `INSPECTOR_SURFACE_CLASS`), không viền, không bo góc. Dark: khối dùng `bg-muted` để tách khỏi dải nền.
- Header section cao 44px, tiêu đề `text-sm font-semibold` (`INSPECTOR_SECTION_TITLE_CLASS`), tam giác đặc bên phải: ▼ khi mở, ▶ khi gập. Mọi section có tiêu đề đều gập được; section chính mở sẵn, nhóm ít dùng (Khung, Hiệu ứng, Nâng cao) gập sẵn. Nội dung `px-3 pb-3.5`.
- Control: field 30px (`INSPECTOR_FIELD_CLASS`), select cùng chiều cao/viền, `Switch size="sm"` (tắt: xám, bật: primary), `SegmentedControl` cho lựa chọn loại trừ (X/Y/Z), nhóm nút căn chỉnh gọn có tooltip. Cặp thuộc tính (X/Y, W/H) dùng `INSPECTOR_PAIR_CLASS`; đơn vị là hậu tố trong field.
- Tab Lớp: ô tìm kiếm, mở/thu gọn, icon + tên + hiện/ẩn + khoá; dòng chọn nền `bg-primary/12`, tên `font-semibold`; không kẻ viền giữa các dòng.
- Tab Dữ liệu: nguồn dữ liệu, gắn tag, định dạng giá trị, ngôn ngữ, sự kiện, quyền truy cập; cùng kiểu section và control với tab Thiết kế; lỗi hiện ngay cạnh field.

### Bo góc, bóng, trạng thái

- Bo góc: control nhỏ `rounded-md`, input/nút/card `rounded-lg`, toolbar nổi `rounded-xl`, dialog `rounded-2xl`. Không dùng nút dạng pill trừ badge/chip trạng thái.
- Bóng: header, sidebar, card template không bóng; canvas và toolbar nổi `shadow-md`; dialog bóng đậm hơn.
- Mọi control cần đủ trạng thái default, hover (đổi bề mặt nhẹ: `hover:bg-accent`), focus (vòng `ring-ring`), active/selected, disabled, loading, error. Transition 120–180ms (`duration-150`) cho màu, nền, viền, opacity; không animation gây phân tâm khi thao tác chính xác.
- Responsive: desktop trước. Dưới `md` panel trái/phải thành bottom sheet có tab bar, menu cuộn ngang không tràn trang, canvas vẫn là vùng chính, không thu nhỏ cả giao diện desktop.
- Accessibility: nút chỉ có icon có `aria-label` + `title`, trạng thái không chỉ truyền bằng màu (kèm chữ/icon), tay nắm và control nhỏ vẫn đủ vùng bấm.

## Inspector (tab Thiết kế)

Áp dụng cho panel bên phải của designer (`src/features/designer/components/inspector/`). Hằng class dùng chung nằm trong `inspector/inspector-styles.ts`; không viết lại class nhãn hay field trong từng file.

| Thành phần | Quy định |
| --- | --- |
| Nhãn field | `INSPECTOR_LABEL_CLASS`: `text-2xs font-medium text-muted-foreground` (11px), nằm trên control. Không dùng `text-primary` cho nhãn. |
| Nhãn hàng (toggle, pill) | `INSPECTOR_ROW_LABEL_CLASS` (`text-2xs`), cùng cỡ chữ, nằm bên trái control. |
| Field nhập (text, số, select) | `INSPECTOR_FIELD_CLASS`: cao `h-8.5`, `rounded-lg`, `border-input/80`, `bg-field/70`, `text-xs`. |
| Hai field cạnh nhau | `INSPECTOR_PAIR_CLASS`: `grid grid-cols-2 gap-2`. |
| Tiêu đề block trong group | `INSPECTOR_BLOCK_TITLE_CLASS`: `text-2xs font-bold text-foreground`. Group (cấp cao nhất) là accordion có thể thu gọn. |
| Toggle | `ToggleControl`, dùng `Switch size="sm"`. Không thu nhỏ bằng `scale-*`. |
| Số | Ô số có ↑/↓ để tăng/giảm. Enter hoặc blur để lưu, Esc để trả về giá trị cũ. |
| Màu | Ô màu có hex, độ trong suốt và nút reset khi giá trị là tuỳ chọn. Mặc định hiển thị phải khớp màu widget thật khi chưa đặt. |
| Lựa chọn | Dưới 4 lựa chọn ngắn hoặc có icon thì dùng `SegmentedControl`. Còn lại dùng `Select`. Không dùng `<select>` gốc của trình duyệt. |
| Cỡ chữ | Ô số kèm menu preset. |
| Nút | Chỉ dùng 4 kiểu trong `inspector/InspectorButtons.tsx`, không dùng `Button` tự chỉnh `h-*`/`text-*`: (1) `InspectorIconButton` – icon ghost 24px, icon 14px; `field` khi đứng cạnh field (cao 30px); `tone="danger"` cho xoá. (2) `InspectorAddButton` – "+ Thêm…" cuối danh sách, outline, full width, 28px. (3) `InspectorButton` – nút phụ outline 28px, chữ 12px. (4) `InspectorButton tone="primary"` – nút chính, tối đa một nút mỗi vùng. Ngoại lệ: control dạng field/hàng danh sách/chip (picker, dòng cây, token tag) không phải nút. |
| Hint và trạng thái trống | Field phức tạp có `InspectorHint`. Tab không được trống: nếu type không có field nội dung thì vẫn hiện nhóm Bố cục và Kiểu. |

Thứ tự group của mọi widget: Nội dung → Bố cục → Kiểu → Hiệu ứng & nâng cao. Nhóm Hiệu ứng & nâng cao mặc định đóng.

Quy ước chữ và màu: mọi chuỗi qua `t()`, không có fallback tiếng Việt trong `t(key, '…')`. Màu mặc định của inspector phải lấy từ cùng giá trị mà renderer dùng.

### Chuẩn mặc định trang Design

Trong trang Design, các token bo góc `sm`, `md`, `lg`, `xl`, `2xl` cùng ánh xạ về 8px, áp dụng cả dialog/menu qua portal. Khi viết mới dùng `rounded-lg` (8px theo thang shadcn hiện tại). Giữ `rounded-none` cho nhóm control liền nhau và `rounded-full` cho avatar, dấu trạng thái, tay nắm; canvas/HMI giữ thang bo góc riêng. Quy tắc này ưu tiên hơn các mức bo khác trong hướng dẫn editor ở trên.

Badge trung tính (`secondary`, `outline`, `offline`, `archived`, `DetailBadge` neutral) dùng nền trong suốt, không tô xám; badge mặc định và trạng thái dùng màu primary hoặc màu trạng thái tương ứng.
