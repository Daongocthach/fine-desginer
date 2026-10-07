# Design system FINE Designer

Áp dụng cho UI app trong `designer-web`. Nguồn thực tế: `src/common/components/ui/`, `src/styles/globals.css`, `src/styles/designer.css` và [AGENTS.md](AGENTS.md). Nội dung người dùng thiết kế trên canvas có cấu hình riêng.

## Component và token

Ưu tiên shadcn/ui/Radix primitives có sẵn cùng Tailwind CSS. Dùng `Button`, `Input`, `Select`, `Textarea`, `NumberInput`, `ColorInput`, `Dialog`, `AlertDialog`, `Card`, `Badge`, `Chip` thay vì dựng lại tương tác bằng thẻ HTML và class rời rạc. `cn()` nằm tại `@/utils/cn`.

Dùng các token `bg-background`, `text-foreground`, `bg-primary`, `border-border`, `text-muted-foreground`, `ring-ring`. Form control dùng `bg-field`, `bg-field-hover`, `border-input`; tránh gán màu trắng/navy riêng làm mất đồng bộ theme.

| Thành phần                      | Bo góc                      |
| ------------------------------- | --------------------------- |
| Button và form control mặc định | rounded-xl                  |
| Control h-7, icon-xs            | rounded-lg                  |
| Dialog, AlertDialog, Card       | rounded-2xl                 |
| Dropdown/select content         | rounded-xl; item rounded-lg |
| Badge                           | rounded-md hoặc shape pill  |
| Chip                            | rounded-lg hoặc pill        |

## Button

Import từ `@/common/components/ui/button`. Variant: default, secondary, outline, ghost, destructive, link. Default variant là primary; default size là 36 px.

| Size               | Kích thước     |
| ------------------ | -------------- |
| xs / icon-xs       | h-7 / 28 × 28  |
| sm / icon-sm       | h-8 / 32 × 32  |
| md, default / icon | h-9 / 36 × 36  |
| lg / icon-lg       | h-10 / 40 × 40 |

Nút chỉ có icon phải có accessible name qua aria-label hoặc nội dung đọc được. Dùng disabled khi hành động không khả dụng; hiển thị pending khi mutation đang chạy. `asChild` hỗ trợ phối hợp với link mà không lồng button bên trong link.

## Form control

Các control hỗ trợ label, hint, error, required, labelPlacement, containerClassName và labelClassName. Label mặc định nằm trên; labelPlacement left dành cho hàng control. Input hỗ trợ startIcon. Đặt label của Select trên SelectTrigger.

```tsx
<Input label={t('common.searchLabel')} value={query} onChange={(event) => setQuery(event.target.value)} />
```

Ví dụ trên giả định component có `t`, `query`, `setQuery`. Chuỗi hiển thị phải qua i18n, không sao chép literal tiếng Việt vào JSX.

Dùng `FormField` cho control tùy biến hoặc nhóm control. Có htmlFor thì label liên kết trực tiếp; không có thì group dùng aria-labelledby. Control không có label hiển thị chỉ phù hợp khi đã có ngữ cảnh rõ và vẫn cần accessible name. SelectItem không dùng value rỗng; Select dùng value rỗng để hiển thị placeholder.

Prop error cung cấp trạng thái invalid và thông báo field. Lỗi server của form dùng FormErrorAlert; toast dùng cho kết quả thao tác. Zod schema trả key dịch, form dùng React Hook Form và resolver; đọc field qua useWatch.

## Bố cục, trạng thái và theme

Form/toolbar/dialog mặc định h-9; sidebar và inspector dày đặc có thể dùng h-8, text-xs. Control rất nhỏ h-7 giữ rounded-lg. Tránh thay toàn bộ kích thước mặc định chỉ để giải quyết một layout cục bộ.

Dùng LoadingState, EmptyState, ErrorBanner, RouteFallback và data-table primitives có sẵn. Kiểm tra loading, empty, error, disabled, focus và selected; không chỉ kiểm tra dữ liệu thành công. Giữ focus ring và keyboard behavior của Radix.

Khối tùy biến giống field dùng nền/viền field chung. Textarea nằm trong composer đã có bề mặt có thể bỏ nền/viền riêng và dùng focus-within ở wrapper; vẫn giữ nhãn truy cập.

UI theo theme provider; không đọc localStorage trực tiếp ở từng component. Layout cần kiểm tra desktop và các breakpoint hiện hữu 900/600 px nếu bị ảnh hưởng. Geometry, resize, transform và animation SCADA có thể dùng inline style khi cần dữ liệu động; UI form thông thường ưu tiên Tailwind.

## Quy tắc mở rộng

Component chỉ dùng ở một feature nằm trong feature đó. Primitive tái sử dụng đặt ở common/components/ui với tên file kebab-case. Giữ typed props và import type; không thêm kiểu any để tránh sửa contract.

Khi thêm widget, đồng bộ type, palette, registry, property panel, binding/action, locale và contract backend. Khi sửa UI, chạy các kiểm tra trong [AGENTS.md](AGENTS.md) và kiểm tra trạng thái tương tác liên quan.
