# Screen Container (khung nhúng màn hình có điều kiện)

Widget `SCREEN_CONTAINER` hiện **một screen khác của dự án** bên trong khung của nó. Screen nào được hiện do một **giá trị chọn** quyết định (tag, biến nội bộ, hoặc biến phiên — xem phần 2). Tương đương *Screen Window* (WinCC) / *Embedded View* (Ignition).

- Điều kiện đúng/sai: hai trang `true` → A, `false` → B.
- Radio: radio ghi `0/1/2` vào một biến, container đọc biến đó.
- Trạng thái máy: `1/2/3` → trang tương ứng, có trang mặc định.

## 1. Mô hình dữ liệu (`widget.config`)

```ts
interface ScreenContainerPage {
  /** So khớp với giá trị chọn sau khi chuẩn hóa (xem selectScreenContainerPage). */
  value: string
  screenId: string
  /** Nhãn hiển thị trong designer (tùy chọn). */
  label?: string
  /** Tham số: tag id dùng trong screen con → tag id hiện thay (giống tagMap của popup). */
  tagMap?: Record<string, string>
}

interface ScreenContainerConfig {
  pages: ScreenContainerPage[]          // tối đa 50
  /** Screen hiện khi không trang nào khớp; rỗng = khung trống. */
  defaultScreenId?: string
  /** Giá trị chọn tĩnh khi không có binding (và để xem trước trong designer). */
  page?: string
  /** none = giữ kích thước gốc, cắt phần thừa; contain = co giãn giữ tỉ lệ; stretch = kéo giãn cho vừa. */
  fit?: 'none' | 'contain' | 'stretch'   // mặc định 'contain'
  background?: string
  borderColor?: string; borderWidth?: number; radius?: number
}
```

Thuộc tính bindable: `page` (giá trị chọn) và `visible`. Binding `page` dùng hệ binding hiện có (tag/biến nội bộ, READ).

### Chuẩn hóa giá trị chọn
`selectScreenContainerPage(config, rawValue)` (pure, `designer-web/src/features/widgets/utils/screen-container.utils.ts`):
- `rawValue` = giá trị bound `page` nếu có, ngược lại `config.page`.
- boolean → `'true' | 'false'`; number → `String(n)` (số nguyên không có `.0`); string → trim; null/undefined → không khớp.
- So khớp không phân biệt hoa thường với `page.value.trim()`. Ngoài ra `'1'` khớp `'true'` và `'0'` khớp `'false'` khi giá trị là boolean/số 0/1 và trang dùng `true/false`.
- Không khớp → `defaultScreenId`, rồi đến không có gì.
- Trả `{ screenId, tagMap } | null`.

### Chống lặp vô hạn
Screen con có thể chứa container khác. Giới hạn **độ sâu 3** và **không nhúng lại screen đang ở trên đường nhúng** (kể cả screen chủ). Vượt giới hạn → khung hiện thông báo lỗi nhỏ, không render.

## 2. Biến phạm vi phiên (giai đoạn 2)
Biến nội bộ thêm `scope: 'PROJECT' | 'SESSION'`. Biến `SESSION` là tag thật (binding vẫn trỏ tag id), nhưng giá trị chỉ giữ ở client: mỗi màn hình vận hành có giá trị riêng, ghi không gửi lên server. Chi tiết ở brief giai đoạn 2.

## 3. Render
- **Runtime/Preview**: `RuntimeWidgetCanvas` cung cấp `EmbeddedScreenContext` gồm `getScreenWidgets(screenId)` (nếu có nguồn sẵn) và `renderScreen(...)` render một `RuntimeWidgetCanvas` lồng nhau với cùng values/handlers/popupStack. Component `ScreenContainerWidget` chọn trang, lấy widget của screen (từ context; không có thì `useScreenWidgets`), áp `remapTagIds(widgets, tagMap)`, rồi render vào div `overflow:hidden` có scale theo `fit` (kích thước gốc = width/height của screen con).
- **Runtime**: nguồn là `snapshot.widgetsByScreen` (đã localize + glossary như screen chính).
- **Đăng ký tag**: `screenContainerTagIds(widgets, getScreenWidgets, depth)` trả tag id bound của **mọi trang** (và default) của mọi container, đệ quy theo giới hạn trên; Runtime và Preview gộp vào `visibleTagIds` để đổi trang không bị trống giá trị.
- **Designer canvas**: hiện nội dung trang đang chọn (theo `config.page`, không có thì trang đầu, rồi default) ở chế độ mẫu, không tương tác; chưa cấu hình trang → placeholder có hướng dẫn.

## 4. Inspector
Mục "Trang" trong Design panel: danh sách trang (giá trị, screen bằng `ScreenTargetSelect`, nhãn, nút xóa, nút thêm), screen mặc định, chế độ `fit`, giá trị xem trước (`page`). Không cho chọn chính screen đang sửa. Tham số `tagMap` mỗi trang: v1 lưu & áp dụng nếu có; UI chỉnh tagMap là việc sau.

## 5. Catalog
`widget_definitions`: type `SCREEN_CONTAINER`, category `LAYOUT`, icon `app-window`, 480×300, default config `{"pages":[],"fit":"contain","background":"transparent"}`, property schema `{"sections":["design"],"bindable":["page","visible"]}`. Migration SQL (`database/migrations/052_*.sql`) + Prisma migration tương ứng; thêm vào `designer-server/src/hmi-core/builtins.ts`.
