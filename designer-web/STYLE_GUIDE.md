# STYLE_GUIDE.md — FINE Designer UI & Component Design System

Tài liệu quy chuẩn giao diện thống nhất cho toàn bộ **FINE Designer Web**. Phong cách hướng tới hiện đại, mềm mại và rõ ràng (tham khảo Linear, Vercel, Supabase, Radix UI), vẫn giữ chất kỹ thuật công nghiệp.

---

## 1. Nguyên tắc cốt lõi

### 1.1. Bo góc mềm

| Thành phần | Bo góc |
| :--- | :--- |
| `Button` (sm/md/lg/icon), `Input`, `SelectTrigger`, `Textarea`, `NumberInput`, `ColorInput` | `rounded-xl` (12px) |
| Control nhỏ `h-7` trở xuống (`Button size="xs"`/`"icon-xs"`, select trong thẻ binding), ô chọn màu | `rounded-lg` (8px) |
| `SelectContent`, `DropdownMenuContent` | `rounded-xl`, item bên trong `rounded-lg` |
| `Dialog`, `AlertDialog`, `Card` | `rounded-2xl` |
| `Chip` | `rounded-lg` (hoặc `pill`) |
| `Badge` | `rounded-md` (hoặc `shape="pill"`) |

Không override form control về `rounded-md`/`rounded-sm`, và không override `DialogContent` về `rounded-md`.

### 1.2. Nền field theo theme

Mọi ô nhập, select, textarea dùng token trong `src/styles/globals.css`, không tự gán màu nền:

| Token | Theme sáng | Theme tối | Dùng cho |
| :--- | :--- | :--- | :--- |
| `bg-field` (`--field`) | `#ffffff` | `#111b2f` | Nền control |
| `bg-field-hover` (`--field-hover`) | `#ffffff` | `#15213a` | Nền khi hover |
| `border-input` (`--input`) | `#d5dde7` | `#243047` | Viền control |

- Không dùng `bg-white`, `bg-background`, `dark:bg-[#...]` trên `Input`/`SelectTrigger`/`Textarea`/`NumberInput`.
- Khối tuỳ biến trông như field (segmented toggle, lưới icon, composer chat, JSON editor) dùng `rounded-xl border border-input bg-field shadow-xs`.
- Form đăng nhập/đăng ký dùng `src/styles/login.css` nhưng cũng đọc `var(--field)` và `var(--input)`.

### 1.3. Kích thước

| Size | Chiều cao | Dùng cho |
| :--- | :--- | :--- |
| `xs` | 28px (`h-7`) | Control dày đặc, bảng, thẻ binding |
| `sm` | 32px (`h-8`) | Panel thuộc tính, sidebar Designer, pagination |
| `md` / `default` | 36px (`h-9`) | **Mặc định** cho form, toolbar, dialog |
| `lg` | 40px (`h-10`) | Đăng nhập, CTA chính |

Trong panel dày đặc, thêm `className="h-8 text-xs"` cho control và `className="text-xs"` cho `SelectContent` (item kế thừa cỡ chữ).

### 1.4. Trạng thái

- Hover: viền đậm nhẹ `hover:border-foreground/20`.
- Focus: `border-primary` + `ring-[3px] ring-primary/20` (có sẵn trong control).
- Lỗi: truyền prop `error` → viền đỏ, `aria-invalid`, thông báo `role="alert"`.
- Nút: `active:scale-[0.98]`; nút chính có `shadow-xs hover:shadow-sm`.

---

## 2. Form field có nhãn tích hợp

`Input`, `Textarea`, `NumberInput`, `SelectTrigger`, `ColorInput` nhận chung các prop:

| Prop | Mô tả |
| :--- | :--- |
| `label` | Nhãn hiển thị; tự sinh `id` và liên kết `htmlFor` |
| `hint` | Mô tả phụ bên dưới control, liên kết `aria-describedby` |
| `error` | Thông báo lỗi; đặt `aria-invalid` |
| `required` | Hiển thị dấu `*` cạnh nhãn (Select nhận thêm `aria-required`) |
| `labelPlacement` | `'top'` (mặc định) hoặc `'left'` (nhãn cùng hàng, dùng cho toolbar/pagination) |
| `containerClassName` | Class cho wrapper ngoài cùng (độ rộng, grid span) |
| `labelClassName` | Class bổ sung cho nhãn |

`Input` có thêm `startIcon` (icon đầu ô, ví dụ tìm kiếm). Không truyền `label`/`hint`/`error` thì control render trần như trước.

Nhãn mặc định `text-xs font-medium text-muted-foreground`, chuyển sang `text-foreground` khi field được focus và sang đỏ khi có lỗi. Chuỗi nhãn không tự chèn `*`; dùng prop `required`.

```tsx
import { Search } from 'lucide-react'
import { Input } from '@/common/components/ui/input'
import { NumberInput } from '@/common/components/ui/number-input'
import { ColorInput } from '@/common/components/ui/color-input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'

<Input label="Tên dự án" required value={name} onChange={(e) => setName(e.target.value)} />

<Input label={t('common.searchLabel')} startIcon={<Search size={16} />} placeholder="Tìm kiếm..." />

<Select value={status} onValueChange={setStatus}>
  <SelectTrigger label="Trạng thái">
    <SelectValue />
  </SelectTrigger>
  <SelectContent>
    <SelectItem value="RUNNING">Đang chạy</SelectItem>
  </SelectContent>
</Select>

<NumberInput label="Chiều rộng" unit="px" value={width} onValueChange={setWidth} />

<ColorInput label="Màu nền" value={color} onValueChange={setColor} />
```

- Đặt `label` trên `SelectTrigger`, không phải `Select`.
- `Select` dùng `value=""` để hiển thị placeholder; `SelectItem` không được có `value=""`.
- Ô tìm kiếm trong sidebar hẹp đã có tiêu đề panel ngay phía trên có thể bỏ nhãn hiển thị, nhưng bắt buộc có `aria-label`.

### 2.1. FormField (`src/common/components/ui/form-field.tsx`)

Dùng khi field chứa control tuỳ biến hoặc một nhóm control (nhóm nút căn lề, lưới ảnh, nút chọn file):

```tsx
import { FormField } from '@/common/components/ui/form-field'

<FormField label="Căn lề chữ">
  <div className="grid grid-cols-3 overflow-hidden rounded-xl border border-input bg-field shadow-xs">...</div>
</FormField>
```

Không truyền `htmlFor` thì `FormField` render `role="group"` kèm `aria-labelledby`. Có `htmlFor` thì nhãn liên kết trực tiếp tới control.

### 2.2. Textarea nhúng trong khối tuỳ biến

Khi `Textarea` nằm trong container đã có nền/viền field (composer AI, JSON editor), tắt bề mặt riêng của textarea và đặt focus ring lên container:

```tsx
<div className="rounded-xl border border-input bg-field shadow-xs focus-within:border-primary focus-within:ring-[3px] focus-within:ring-primary/20">
  <Textarea
    aria-label="Nhắn tin cho Trợ lý"
    className="rounded-none border-0 bg-transparent shadow-none hover:bg-transparent focus-visible:bg-transparent focus-visible:ring-0"
  />
</div>
```

---

## 3. Button (`src/common/components/ui/button.tsx`)

Biến thể: `default` (primary), `secondary`, `outline`, `ghost`, `destructive`, `link`.

| Size | Kích thước | Lớp CSS |
| :--- | :--- | :--- |
| `xs` | 28px | `h-7 px-2.5 text-xs rounded-lg` |
| `sm` | 32px | `h-8 px-3 text-xs rounded-xl` |
| `md` / `default` | 36px | `h-9 px-4 text-sm rounded-xl` |
| `lg` | 40px | `h-10 px-5 text-sm font-semibold rounded-xl` |
| `icon-xs` | 28×28px | `h-7 w-7 rounded-lg` |
| `icon-sm` | 32×32px | `h-8 w-8 rounded-xl` |
| `icon` | 36×36px | `h-9 w-9 rounded-xl` |
| `icon-lg` | 40×40px | `h-10 w-10 rounded-xl` |

Nút xoá nhanh trong ô tìm kiếm: `Button variant="ghost" size="icon-xs"` đặt `absolute` bên phải, có `aria-label`.

---

## 4. Badge & Chip

- **Badge** (`badge.tsx`): thông tin chỉ đọc (Running, Stopped, Admin). Biến thể `default`, `secondary`, `outline`, `active`, `warning`, `destructive`, `info`, `offline`, `archived`; `shape="pill"` khi cần dạng viên thuốc.
- **Chip** (`chip.tsx`): thẻ tương tác (lọc, chọn, xoá). Hỗ trợ `selected`, `onRemove`, `icon`, bàn phím Enter/Space.

---

## 5. Quy tắc bắt buộc

1. Không viết `<button>`, `<input>`, `<select>`, `<textarea>` trần cho UI ứng dụng; dùng primitives trong `src/common/components/ui/`. Ngoại lệ: widget HMI runtime (`src/features/widgets/`), ô sửa text trực tiếp trên canvas, `input type="file"` ẩn và form đăng nhập/đăng ký (`login.css`).
2. Mọi input/select có nhãn: ưu tiên prop `label` hoặc `FormField`; chỉ dùng `aria-label` khi ngữ cảnh đã có nhãn hiển thị rõ ràng.
3. Không override nền và bo góc của form control; để token `bg-field`, `border-input` xử lý cả hai theme.
4. Phân biệt Badge (chỉ đọc) và Chip (tương tác).
5. Kiểm tra cả theme sáng và tối khi thêm hoặc sửa control.
