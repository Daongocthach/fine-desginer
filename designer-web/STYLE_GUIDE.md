# STYLE_GUIDE.md — FINE Designer UI & Component Design System

Tài liệu quy chuẩn phong cách giao diện (Design System) thống nhất cho toàn bộ ứng dụng **FINE Designer Web**.

Mọi component tương tác, hiển thị trạng thái và form controls đều tuân theo chuẩn thẩm mỹ **Hiện đại (Modern & Wow)**, mang phong cách kỹ thuật công nghiệp tinh tế, sắc sảo (lấy cảm hứng từ Linear, Vercel, Supabase và Radix UI).

---

## 1. Triết lý thiết kế cốt lõi

1. **Chuẩn bo góc thống nhất (`rounded-md` - 6px/8px)**:
   - Tất cả các control như **Button, Input, Select, Textarea, NumberInput, Badge, Chip** đều mặc định dùng **`rounded-md`**.
   - Tránh việc trộn lẫn không nhất quán giữa `rounded-xl`, `rounded-full` và `rounded-2xl` trên các control tương tác cơ bản.
   - Badge và Chip hỗ trợ tuỳ chọn bo tròn hoàn toàn `pill` / `shape="pill"` khi cần thể hiện status capsule mềm mại.

2. **Kích thước chuẩn (`md` - Height 36px / `h-9`)**:
   - Nút bấm, ô nhập văn bản và dropdown chọn đều có chiều cao chuẩn mặc định `md` (`h-9` / 36px) để đồng bộ hoàn hảo khi đặt cạnh nhau trong action bar hoặc form group.
   - Các kích thước hỗ trợ đồng bộ: `xs` (28px), `sm` (32px), `md` / `default` (36px), `lg` (40px).

3. **Độ nảy & Phản hồi xúc giác (Tactile Depth & Micro-interactions)**:
   - Hiệu ứng nhấn đàn hồi: `active:scale-[0.98]` trên toàn bộ Button và Chip tương tác.
   - Viền highlight ánh sáng phía trên nút chính: `shadow-xs hover:shadow-sm`.
   - Vòng tiêu điểm (focus ring) hiện đại: `focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:border-primary`.

---

## 2. Danh mục UI Components & Hướng dẫn sử dụng

### 2.1. Button (`src/components/ui/button.tsx`)

Nút bấm hành động chuẩn, xây dựng trên `@radix-ui/react-slot` và `class-variance-authority`.

#### Biến thể (Variants)
- `default`: Nút chính nổi bật (Primary Action), nền xanh `bg-primary`, đổ bóng nhẹ `shadow-xs`, co giãn `active:scale-[0.98]`.
- `secondary`: Nút phụ (Secondary Action), nền xám dịu `bg-secondary`, viền tinh tế.
- `outline`: Nút viền trong suốt nhẹ, thích hợp làm nút Hủy (Cancel), nút lọc, hoặc các nút phụ trên nền thẻ.
- `ghost`: Nút không viền không nền, hiển thị nền khi hover.
- `destructive`: Nút thao tác nguy hiểm (Xóa, Ngắt kết nối), tông đỏ hồng `bg-destructive`.
- `link`: Nút dạng đường dẫn gạch chân.

#### Kích thước (Sizes)
| Size | Chiều cao | Lớp CSS | Sử dụng |
| :--- | :--- | :--- | :--- |
| `xs` | 28px | `h-7 px-2.5 text-xs rounded-md` | Bảng dữ liệu, nút compact trong thanh công cụ |
| `sm` | 32px | `h-8 px-3 text-xs rounded-md` | Thanh header phụ, modal phụ, card action |
| `md` / `default` | 36px | `h-9 px-4 py-2 text-sm rounded-md` | **Kích thước chuẩn mặc định** cho form, modal chính |
| `lg` | 40px | `h-10 px-5 text-sm font-semibold rounded-md` | Trang Landing, form đăng nhập, CTA chính |
| `icon-xs` | 28x28px | `h-7 w-7 rounded-md` | Icon button nhỏ trong table row |
| `icon-sm` | 32x32px | `h-8 w-8 rounded-md` | Icon button chuẩn cạnh input |
| `icon` | 36x36px | `h-9 w-9 rounded-md` | Icon button chuẩn |
| `icon-lg` | 40x40px | `h-10 w-10 rounded-md` | Icon button lớn |

#### Mẫu code
```tsx
import { Button } from '@/components/ui/button'
import { Plus, Trash2 } from 'lucide-react'

// Nút chính kèm icon
<Button size="sm">
  <Plus size={16} /> Thêm mới
</Button>

// Nút phụ viền mảnh
<Button variant="outline" size="sm">
  Hủy bỏ
</Button>

// Nút icon xóa
<Button variant="outline" size="icon-sm" className="text-destructive">
  <Trash2 size={14} />
</Button>
```

---

### 2.2. Badge (`src/components/ui/badge.tsx`)

Thẻ hiển thị trạng thái dữ liệu (Status Tag / Indicator).

#### Biến thể (Variants)
- `default`: Nền primary xanh đậm, chữ trắng.
- `secondary`: Tông xám trung tính nhẹ.
- `outline`: Chỉ có viền, nền trong suốt.
- `active`: Trạng thái hoạt động / Thành công (Running, Active, Online, Success) - viền và nền xanh ngọc (`emerald`).
- `warning`: Trạng thái cảnh báo / Chờ (Warning, Pending) - viền và nền hổ phách (`amber`).
- `destructive`: Trạng thái lỗi / Nguy hiểm (Critical, Failed, Error) - viền và nền hoa hồng (`rose`).
- `info`: Trạng thái thông tin (Info, Engineer) - viền và nền xanh dương dịu (`blue`).
- `offline`: Trạng thái dừng / Tắt (Stopped, Inactive, Offline) - viền và nền xám trung tính (`slate`).
- `archived`: Trạng thái lưu trữ (Archived) - viền và nền tối mờ.

#### Tuỳ chọn hình dáng & kích thước
- `shape="default"`: Bo góc kỹ thuật **`rounded-md`** (Mặc định).
- `shape="pill"`: Bo góc tròn viên thuốc **`rounded-full`**.
- `size`: `"sm"`, `"md"` (hoặc `"default"`), `"lg"`.

#### Mẫu code
```tsx
import { Badge } from '@/components/ui/badge'

// Badge trạng thái Running
<Badge variant="active">
  <span className="w-1.5 h-1.5 rounded-full bg-[#10b981]" />
  <span>ĐANG CHẠY</span>
</Badge>

// Badge cảnh báo
<Badge variant="warning">CẢNH BÁO</Badge>
```

---

### 2.3. Chip (`src/components/ui/chip.tsx`)

Thẻ tương tác (Interactive Tag / Filter Chip) dùng cho bộ lọc, danh sách tag dự án, hoặc chọn lựa đa mục.

#### Đặc tính nổi bật
- Mặc định bo góc kỹ thuật **`rounded-md`** (hỗ trợ `pill` nếu cần).
- Hỗ trợ chọn/bỏ chọn (`selected={true}`).
- Hỗ trợ nút xóa nhanh (`onRemove={(e) => handleDelete()}`).
- Hỗ trợ icon/avatar phía trước (`icon={<Tag size={12} />}`).
- Tương tác bàn phím đầy đủ (Enter / Space để kích hoạt).

#### Mẫu code
```tsx
import { Chip } from '@/components/ui/chip'
import { Tag } from 'lucide-react'

// Chip chọn lọc có thể click và có nút xóa
<Chip
  variant="default"
  size="sm"
  selected={isSelected}
  icon={<Tag size={12} />}
  onClick={() => setIsSelected(!isSelected)}
  onRemove={() => handleRemoveTag()}
>
  SCADA Sensor
</Chip>
```

---

### 2.4. Input (`src/components/ui/input.tsx`)

Ô nhập văn bản tiêu chuẩn cho toàn hệ thống.

#### Đặc tính
- Bo góc **`rounded-md`**, chiều cao chuẩn `h-9` (`md`).
- Đổ bóng nhẹ `shadow-xs`.
- Viền `border-input`, đổi màu nhẹ khi hover `hover:border-slate-400 dark:hover:border-slate-600`.
- Vòng focus xanh công nghệ tinh tế: `focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:border-primary`.

#### Mẫu code
```tsx
import { Input } from '@/components/ui/input'
import { Search } from 'lucide-react'

// Input cơ bản
<Input placeholder="Nhập tên dự án..." />

// Input có icon tìm kiếm
<div className="relative">
  <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground z-10" />
  <Input placeholder="Tìm kiếm nhanh..." className="pl-9" />
</div>
```

---

### 2.5. Label (`src/components/ui/label.tsx`)

Nhãn chuẩn cho form và thuộc tính widget.

#### Biến thể (Variants)
- `default`: Nhãn form chuẩn (`text-sm font-medium text-foreground`).
- `muted`: Nhãn tiêu đề mục (`text-xs font-semibold uppercase tracking-wider text-muted-foreground`).
- `small`: Nhãn phụ kích thước nhỏ (`text-xs font-medium text-foreground`).
- `required={true}`: Tự động hiển thị dấu hoa thị màu đỏ `*` bắt buộc.

#### Mẫu code
```tsx
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'

<div className="space-y-1.5">
  <Label required htmlFor="project-name">Tên dự án</Label>
  <Input id="project-name" required />
</div>
```

---

### 2.6. Textarea, Select & NumberInput

- **Textarea** (`src/components/ui/textarea.tsx`): Bo góc `rounded-md`, đổ bóng `shadow-xs`, đồng bộ màu border và focus ring với `Input`.
- **Select** (`src/components/ui/select.tsx`): `SelectTrigger` và `SelectContent` đồng bộ bo góc `rounded-md`, chiều cao `h-9`.
- **NumberInput** (`src/components/ui/number-input.tsx`): Ô nhập số chuyên dụng cho toạ độ và thông số SCADA, bo góc `rounded-md`, 2 nút tăng giảm bo góc `rounded-r-md`.

---

## 3. Quy tắc bắt buộc khi code giao diện mới hoặc chỉnh sửa

1. **Tuyệt đối không viết thẻ `<button>` trần với class CSS tùy tiện**: Luôn dùng `<Button variant="..." size="...">` từ `@/components/ui/button`.
2. **Không tự inline class bo góc bất đối xứng**: Tránh viết `rounded-xl` hay `rounded-2xl` cho các button, input hoặc table actions; giữ vững chuẩn **`rounded-md`**.
3. **Phân biệt rõ Badge và Chip**:
   - Dùng **Badge** cho thông tin chỉ đọc (Read-only status: Online, Stopped, Admin role).
   - Dùng **Chip** khi người dùng có thể nhấp chuột chọn (Selectable filter) hoặc xóa (Removable tag).
4. **Form Field chuẩn**: Luôn kết hợp `<Label>` và `<Input>` trong khối `<div className="space-y-1.5">`.
