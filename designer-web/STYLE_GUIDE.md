# Design system FINE Designer

Áp dụng cho UI app trong `designer-web`. Nguồn thực tế: `src/common/components/ui/`, `src/styles/globals.css`, `src/styles/designer.css` và [AGENTS.md](AGENTS.md). Nội dung người dùng thiết kế trên canvas có cấu hình riêng.

## Component và token

Ưu tiên shadcn/ui/Radix primitives có sẵn cùng Tailwind CSS. Dùng `Button`, `Input`, `Select`, `Textarea`, `NumberInput`, `ColorInput`, `Dialog`, `AlertDialog`, `Card`, `Badge`, `Chip` thay vì dựng lại tương tác bằng thẻ HTML và class rời rạc. `cn()` nằm tại `@/utils/cn`.

Panel chi tiết chỉ đọc (Tag Manager, OPC UA, Modbus) dùng `DetailSection`, `DetailList` và `DetailBadge` trong `@/common/components/ui/detail-list`: tiêu đề section `text-sm font-semibold` (không viết hoa), danh sách nhãn/giá trị trong khung `rounded-xl`, badge kiểu dữ liệu `neutral` trong bảng và `primary` ở phần chi tiết. Tiêu đề cột bảng dùng chữ thường `text-xs font-medium`.

Dùng các token `bg-background`, `text-foreground`, `bg-primary`, `border-border`, `text-muted-foreground`, `ring-ring`. Form control dùng `bg-field`, `bg-field-hover`, `border-input`; tránh gán màu trắng/navy riêng làm mất đồng bộ theme.

Màu trạng thái dùng token `destructive`, `success`, `warning`, `info` (mỗi token có `-foreground`). Nền nhạt viết `bg-success/10 border-success/25 text-success`; ưu tiên `Badge` variant `destructive`/`active`/`warning`/`info`/`offline`. Không dùng màu palette Tailwind (`bg-slate-*`, `text-blue-*`…), màu hex tuỳ ý (`bg-[#...]`) hay `white` trong UI app; cặp `x dark:y` thay bằng một token. Widget trên canvas (nội dung HMI) dùng token `hmi-*`, không dùng biến thể `dark:`.

Chữ: font sans là Inter, mono là JetBrains Mono (`font-mono`, `var(--font-mono)`), đều đóng gói sẵn. Thang cỡ chữ: `text-3xs` 10px, `text-2xs` 11px, `text-xs` 12px, `text-sm` 14px, `text-base`, `text-lg`; không dùng `text-[Npx]`. Độ đậm: `font-medium` cho nhãn/nút, `font-semibold` cho tiêu đề, `font-bold` chỉ cho số liệu nổi bật; không dùng `font-black`, `font-extrabold`, `font-serif`.

ESLint (`no-restricted-syntax` trong `eslint.config.js`) chặn màu palette/hex/white, cỡ chữ và bo góc tuỳ ý, các font trên và thẻ `<button>` trần ngoài `common/components/ui`.

Bo góc dùng class Tailwind (`rounded-*`), không dùng giá trị tùy ý như `rounded-[8px]`. Token `--radius` trong `src/styles/globals.css` là `0.5rem`, nên thang bo góc trùng mặc định Tailwind: `rounded-sm` 4px, `rounded-md` 6px, `rounded-lg` 8px, `rounded-xl` 12px, `rounded-2xl` 16px.

| Thành phần                                         | Bo góc                       |
| -------------------------------------------------- | ---------------------------- |
| Button, Input, Select, Textarea, NumberInput, Card | rounded-lg (8px)             |
| Badge (`Badge`, `DetailBadge`)                     | rounded-lg (8px) hoặc pill   |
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

Form/toolbar/dialog mặc định h-9; sidebar và inspector dày đặc có thể dùng h-8, text-xs. Mọi kích thước Button, Input, Select, Textarea, Card và Badge đều bo rounded-lg (8px): không ghi đè bằng rounded-md/xl/2xl, `rounded-[...]` hay màu riêng (bg-blue-*, text-white) trên Button; chọn variant/size thay vì className. Ngoại lệ: rounded-none/-l/-r cho nhóm nút liền nhau, rounded-full cho avatar và tay nắm trên canvas. Tránh thay toàn bộ kích thước mặc định chỉ để giải quyết một layout cục bộ.

Dùng LoadingState, EmptyState, ErrorBanner, RouteFallback và data-table primitives có sẵn. Kiểm tra loading, empty, error, disabled, focus và selected; không chỉ kiểm tra dữ liệu thành công. Giữ focus ring và keyboard behavior của Radix.

Khối tùy biến giống field dùng nền/viền field chung. Textarea nằm trong composer đã có bề mặt có thể bỏ nền/viền riêng và dùng focus-within ở wrapper; vẫn giữ nhãn truy cập.

UI theo theme provider; không đọc localStorage trực tiếp ở từng component. Layout cần kiểm tra desktop và các breakpoint hiện hữu 900/600 px nếu bị ảnh hưởng. Geometry, resize, transform và animation SCADA có thể dùng inline style khi cần dữ liệu động; UI form thông thường ưu tiên Tailwind.

## Quy tắc mở rộng

Component chỉ dùng ở một feature nằm trong feature đó. Primitive tái sử dụng đặt ở common/components/ui với tên file kebab-case. Giữ typed props và import type; không thêm kiểu any để tránh sửa contract.

Khi thêm widget, đồng bộ type, palette, registry, property panel, binding/action, locale và contract backend. Khi sửa UI, chạy các kiểm tra trong [AGENTS.md](AGENTS.md) và kiểm tra trạng thái tương tác liên quan.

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
| Hint và trạng thái trống | Field phức tạp có `InspectorHint`. Tab không được trống: nếu type không có field nội dung thì vẫn hiện nhóm Bố cục và Kiểu. |

Thứ tự group của mọi widget: Nội dung → Bố cục → Kiểu → Hiệu ứng & nâng cao. Nhóm Hiệu ứng & nâng cao mặc định đóng.

Quy ước chữ và màu: mọi chuỗi qua `t()`, không có fallback tiếng Việt trong `t(key, '…')`. Màu mặc định của inspector phải lấy từ cùng giá trị mà renderer dùng.
