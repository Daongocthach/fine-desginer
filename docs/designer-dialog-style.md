# Style chung cho popup trong trang Designer

Mọi popup (Dialog) mở từ trang Designer theo **một** kiểu. shadcn/ui + Tailwind, primitive ở `designer-web/src/common/components/ui/dialog.tsx`.

## 1. Header
- Chỉ **tiêu đề**, căn trái. **Không subtitle**: bỏ `DialogDescription` hiển thị. Nếu mô tả chứa thông tin người dùng thật sự cần (cảnh báo, giới hạn), chuyển thành một dòng chữ ngắn trong thân popup hoặc tooltip; còn lại xoá hẳn (không xoá key i18n). Nếu bỏ hết description thì thêm `aria-describedby={undefined}` vào `DialogContent` để Radix không cảnh báo.
- Nút **X ở bên phải** cùng hàng tiêu đề. Không có nút X thứ hai, không có nút "Đóng" trùng chức năng trên header.
- Tiêu đề dùng `DialogTitle` (đã chuẩn: `text-base font-semibold`). Không tự đặt `text-lg`/`text-xl`/`font-bold` cho tiêu đề.

## 2. Hai loại popup

### a) Popup nhỏ (form, xác nhận, chọn) — `max-w-md`/`max-w-lg`/`max-w-2xl`
```tsx
<DialogContent className="max-w-lg" aria-describedby={undefined}>
  <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
  ...thân: space-y-4, label text-xs font-medium text-muted-foreground, nội dung text-sm...
  <DialogFooter>
    <Button variant="outline" onClick={cancel}>Huỷ</Button>
    <Button onClick={save}>Lưu</Button>
  </DialogFooter>
</DialogContent>
```
X mặc định của `DialogContent` (góc phải trên) là nút đóng. Footer căn phải: nút phụ (outline/ghost) trước, nút chính cuối. Nút xoá (destructive) nếu có đặt **bên trái** footer (`mr-auto`).

### b) Popup lớn / công cụ (bảng, query tool, code editor, HTTP API, tag manager…)
```tsx
<DialogContent showCloseButton={false} aria-describedby={undefined}
  className="flex h-[calc(100dvh-32px)] w-[calc(100vw-32px)] max-w-none flex-col gap-0 p-0">
  <DialogBar title={title} actions={<>{/* tối đa 1–3 nút chính, size="sm" */}</>} onClose={onClose} />
  {/* Thanh công cụ (nếu cần): một hàng, không wrap nhiều dòng */}
  <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
    {/* trái: 1–2 trường quan trọng nhất (tên, URL, ô tìm kiếm…) flex-1 */}
    {/* phải: nút Settings2 mở Popover chứa các tuỳ chọn phụ */}
  </div>
  <div className="min-h-0 flex-1 overflow-auto">{/* thân */}</div>
  {/* footer tuỳ chọn: h-12 border-t px-4, cùng quy tắc nút như (a) */}
</DialogContent>
```
- `DialogBar` (export từ `dialog.tsx`): tiêu đề trái, `actions` (nút chính như **Chạy**, **Lưu**), X phải.
- **Không dồn quá nhiều control trên một dòng.** Tối đa ~4 control mỗi hàng. Tuỳ chọn phụ / ít dùng (method, chu kỳ poll, headers/body, rows path, khoá, giới hạn dòng, định dạng…) đưa vào **Popover** mở bằng nút icon `Settings2` (`variant="outline" size="icon-sm"`, `aria-label` = "Cài đặt"), nội dung popover `w-80 space-y-3 p-3`, mỗi trường label trên – input dưới.
- Hành động huỷ diệt (Xoá) không đặt cạnh nút Lưu trên header: đặt trong popover Settings2 (cuối, `variant="ghost"` màu destructive) hoặc trái footer.

## 3. Cỡ chữ & khoảng cách
- Tiêu đề 16px semibold. Thân `text-sm`. Label/phụ `text-xs text-muted-foreground`. Bảng dữ liệu `text-xs` (header `font-medium uppercase tracking-wide text-muted-foreground` hoặc giữ như bảng sẵn có nhưng thống nhất giữa các popup bảng). Code/URL/SQL `font-mono text-xs`.
- Nút trong header/toolbar `size="sm"`; footer `size="default"`. Khoảng cách giữa nút `gap-2`.
- Padding: popup nhỏ giữ `p-6` mặc định; popup lớn `p-0` + thanh `px-4`.

## 4. Không làm
- Không thêm đoạn hướng dẫn/icon trang trí mới.
- Không đổi logic, API, hook; chỉ đổi bố cục/markup/class. Chữ mới phải qua i18n (`vi` nguồn, thêm `en`, `zh`).
- Không đụng AlertDialog xác nhận xoá (giữ nguyên).
