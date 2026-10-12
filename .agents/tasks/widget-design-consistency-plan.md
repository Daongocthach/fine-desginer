# Đồng nhất style và tăng khả dụng của widget trong phần Thiết kế: kế hoạch

> Rà soát ngày 12/10/2026, chỉ đọc code trên working tree hiện tại của `designer-web` (gồm cả thay đổi chưa commit ở `WidgetDesignPanel.tsx`, `ScadaSymbolControls.tsx`, `palette.constants.ts`…). Chưa mở UI trong trình duyệt. Số liệu lấy bằng grep nên chỉ mang tính định hướng.
> Bổ sung cho `widget-ux-review.md` và `widget-sprints/plan.md`. Hai tài liệu đó tập trung vào chuyện widget chạy đúng (binding, ghi tag, runtime). Tài liệu này tập trung vào **style và trải nghiệm khi thiết kế**.

## 0. Tóm tắt

Có ba nguyên nhân chính:

1. **Tab Design có 3 kiểu inspector khác nhau.** Loại widget quyết định người dùng thấy kiểu nào, nên mỗi lần chọn widget khác thì bố cục, nhãn, ô nhập và màu đều thay đổi.
2. **Widget trên canvas không có theme dùng chung.** Mỗi renderer tự hardcode màu (`#2563eb`, `slate-*`, emerald/rose…), bo góc và cỡ chữ riêng. Màu trạng thái chạy/lỗi không thống nhất giữa các widget. Dark mode và theme dự án cũng không áp dụng được đồng đều.
3. **Primitive bị trùng.** Có 2 ô số, 3 ô màu, 2 bộ section "cũ/Modern" và 4 lớp bọc section. Mỗi bộ có hành vi khác nhau, chẳng hạn cách làm tròn, cách commit giá trị và kích thước.

Hướng giải quyết: **gom về 1 bộ control và 1 bố cục inspector chung, rồi thêm một lớp "widget theme" (token) cho renderer**. Sau đó mới làm tiếp phần registry/schema (S4 của lộ trình cũ).

---

## 1. Hiện trạng chi tiết

### 1.1 Inspector (tab Design): 3 hệ song song

| Hệ | Widget dùng | Thành phần |
|---|---|---|
| **A. "Modern"/Figma** | PANEL/GROUP/FRAME/CONTAINER, ICON, TEXT, DATETIME | `ModernLayoutGroup`, `ModernStyleGroup`, `ModernEffectsGroup`, `AppearanceSectionModern`, `TypographySectionModern`, `EffectsSectionModern`, `ModernNumberField`, `ColorWithAlphaField` (`inspector/FigmaDesignSections.tsx`, 1432 dòng) |
| **B. DesignSections "cũ"** | BUTTON, PUSH_BUTTON, SWITCH, NUMERIC/TEXT_INPUT, SELECT, RADIO*/CHECKBOX*, PROGRESS_BAR, 6 loại chart, TAG_TABLE, DATA_TABLE, IMAGE | `LayoutSection`, `AppearanceSection`, `TypographySection`, `EffectsSection` (`inspector/DesignSections.tsx`) cùng `TextControl/NumberControl/ColorControl/…` (`InspectorControls.tsx`) |
| **C. `LegacyDesignPanel`** | Khoảng 30 type còn lại. Trong đó **RECTANGLE, ELLIPSE, TRIANGLE, LINE vẫn nằm trên palette chính**, cùng LED, TANK, GAUGE, MOTOR/PUMP/VALVE…, NAVIGATION_BUTTON, POPUP | shadcn `Input`, `NumberInput`, `ColorField` thô (`WidgetPropertyPanel.tsx`) |

Biểu hiện người dùng gặp:

- **Cặp section trùng chức năng:** `Typography` và `TypographySectionModern`, `Appearance` và `AppearanceSectionModern`, `Effects` và `EffectsSectionModern`. Cùng là "Kiểu chữ" nhưng TEXT và BUTTON hiển thị khác nhau.
- **Ô nhập:** có 2 ô số (`FigmaNumberField` làm tròn theo `step`, `ModernNumberField` luôn làm tròn 0.1, cả hai đều tự cài lại logic kéo và giữ phím) và 3 ô màu (`FigmaColorPill`, `ColorWithAlphaField`, `ColorField` của legacy).
- **Lớp bọc section:** `InspectorSection`, `InspectorSectionModern` (chỉ là wrapper), `DesignGroup`, `Section` nội bộ trong `WidgetDesignPanel`, `AdvancedSection`, `InspectorSubsection`. (Đính chính: `InspectorSection` đã tự làm phẳng section lồng và ẩn tiêu đề trùng, nên không có 2 tầng collapsible. Nhóm C thực ra dùng bộ section Modern cho phần Kiểu. Xem `widget-design-sprints/plan.md` §0.)
- **Nhãn field có khoảng 15 biến thể class.** `ROW_LABEL_CLASS_NAME` dùng `text-primary/80` (màu primary), còn nơi khác dùng `text-muted-foreground`, `text-slate-700`, `uppercase tracking-wider`… Trong inspector có 93 chỗ dùng `text-[10px]/[11px]` tuỳ ý.
- **Chiều cao control** gồm `h-6` (17 chỗ), `h-7` (31), `h-8` (41), `h-8.5` (TextControl), `h-9` (3). STYLE_GUIDE chỉ quy định h-8 cho inspector. `Switch` bị thu nhỏ bằng `scale-75` (`InspectorControls.tsx:229`, `DataTableDesign.tsx:282`), nên vùng bấm bị nhỏ và vòng focus lệch.
- **Fallback màu theme tối trong legacy:** shape dùng `fill` mặc định `#1e293b` (`WidgetPropertyPanel.tsx:389`), chữ dùng `#e2e8f0`. Inspector vì vậy hiện màu khác với màu thật trên canvas.
- **i18n:** 131 lời gọi `t(key, 'fallback tiếng Việt')` trong `designer/components`. `DataBindingPanel.tsx` còn chuỗi tiếng Việt hardcode ("Gán dữ liệu", "Tên biến", "Kiểu dữ liệu", "Thêm biến liên kết", "Thuộc tính:", "Chế độ:"). "Force value" vẫn dùng `prompt()` (`DataBindingPanel.tsx:513`).

### 1.2 Widget trên canvas: không có theme chung

| Vấn đề | Bằng chứng |
|---|---|
| Màu hardcode rải rác | 16 mã hex khác nhau trong các renderer chính. `#2563EB` lặp 13 lần, `#94A3B8` 9 lần. Riêng `scada/` có MotorPump 120 hex, WaterTank 73 hex. |
| Màu trạng thái không thống nhất | "Chạy/OK" có `#10B981`, `#22C55E`, `emerald-400/500/600`. "Lỗi" có `#EF4444`, `#DC2626`, `rose-400/500/600`. "Cảnh báo" có `#F59E0B`, `amber-400/500`. |
| Không theo theme/dark mode | Class `slate-*` gán thẳng: ControlWidgets 94, DashboardWidgets 43, IndustrialWidgets 22, DataWidgets 28, OpcUaDashboard 140. |
| Bo góc mỗi nơi một kiểu | Chỉ riêng `ControlWidgets.tsx` đã dùng 9 kiểu (`rounded-sm/md/lg/xl/full/none/l/r` và `borderRadius` inline). |
| Cỡ chữ tuỳ ý | Khoảng 60 chỗ `text-[Npx]` hoặc `fontSize` số trong renderer. Badge thiết bị nhỏ (9–10px). |
| Hai "ngôn ngữ hình ảnh" cho thiết bị | `IndustrialWidgets` (MOTOR/PUMP/VALVE… vẽ bằng icon Lucide trong thẻ) đặt cạnh bộ symbol SCADA SVG (`scada/`, ICON `iconSet:'scada'`). |
| Kích thước mặc định lệch nhau | Control cao 40/44/48 (`CHECKBOX` 40, `NUMERIC_INPUT/SELECT` 44, `BUTTON/SWITCH/RADIO_GROUP` 48). LED 80×60. |

### 1.3 Khả dụng (các mục cũ vẫn mở)

Các mục từ S2-05 đến S3-11 trong `checklist.json` vẫn `done:false`. Những mục liên quan trực tiếp tới thiết kế: gọn palette và variant (S3-01/02), GAUGE tròn (S3-03), State mapping (S3-04), preset thiết bị (S3-05), i18n/a11y DataBindingPanel (S3-07), legacy panel (S3-08), BUTTON icon picker (S3-09), field "ma" (S3-10).

---

## 2. Nguyên tắc đích

1. **Một inspector, một trật tự:** Nội dung → Dữ liệu/Trạng thái → Bố cục → Kiểu → Hiệu ứng & nâng cao. Widget nào cũng theo đúng trật tự này và chỉ ẩn những block không dùng.
2. **Một bộ control** (`InspectorControls`): `TextField`, `NumberField`, `ColorField`, `SelectField`, `ToggleField`, `SegmentedField`, `IconField`, `TagField`, mỗi loại chỉ có một bản cài đặt. Nhãn, chiều cao (h-8), bo góc (rounded-lg) và cách commit (Enter/blur) giống nhau ở mọi nơi.
3. **Một bộ section dùng chung**: Position, Size, Typography, Fill, Stroke, Corner, Shadow/Effects, State colors. Mỗi section chỉ có một phiên bản.
4. **Widget theme token**: mọi renderer đọc màu, bo góc, cỡ chữ và màu trạng thái từ token. Không hardcode hex hay `slate-*`. Màu trạng thái theo ISA-101: nền trung tính, chỉ tô màu khi có bất thường.
5. **Mặc định đẹp ngay khi thả** trên nền sáng và tối, theo một lưới kích thước thống nhất.

---

## 3. Kế hoạch theo giai đoạn

### P0: Chuẩn hoá nền (2–3 ngày), rủi ro thấp, không đổi hành vi

| ID | Việc | File chính | Nghiệm thu |
|---|---|---|---|
| P0-1 | Viết **inspector spec** trong `STYLE_GUIDE.md` §Inspector: label `text-[11px] font-medium text-muted-foreground`, control h-8 rounded-lg, khoảng cách 6/8/12px, quy tắc 1 hoặc 2 cột, cách viết hint/empty. | `designer-web/STYLE_GUIDE.md` | Được duyệt và trở thành chuẩn cho P1 |
| P0-2 | Sửa `ROW_LABEL_CLASS_NAME` sang `text-muted-foreground`. Gom các biến thể label về 2 hằng `INSPECTOR_LABEL`, `INSPECTOR_SECTION_TITLE`. | `InspectorControls.tsx`, `InspectorSection.tsx`, `designer.constants.ts` | grep `text-primary/80` trong inspector trả về 0 |
| P0-3 | Bỏ `scale-75` trên `Switch`, thêm size `sm` cho `ui/switch`. | `common/components/ui/switch.tsx`, `InspectorControls.tsx`, `DataTableDesign.tsx` | Switch có vùng bấm ≥ 24px, focus ring đúng chỗ |
| P0-4 | Đổi fallback theme tối trong legacy (`#1e293b`, `#e2e8f0`, `#64748b`) sang token sáng, khớp với default renderer. | `WidgetPropertyPanel.tsx` | Màu inspector hiện khớp màu canvas cho shape, LED, GAUGE |
| P0-5 | i18n: chuyển chuỗi hardcode trong `DataBindingPanel.tsx` sang `t()`, thay `prompt()` bằng `Dialog`. Thêm rule eslint (hoặc test) cấm fallback tiếng Việt trong `t()` ở file mới. | `DataBindingPanel.tsx`, locale vi/en/zh | Không còn chữ tiếng Việt trong JSX của `designer/components` |

### P1: Hợp nhất inspector (1–1,5 tuần)

| ID | Việc | Ghi chú |
|---|---|---|
| P1-1 | **Gộp primitive:** giữ `FigmaNumberField` (precision theo step), bỏ `ModernNumberField`. Giữ `FigmaColorPill` (có alpha, eye) làm `ColorField` duy nhất và bỏ `ColorWithAlphaField` cùng `ColorField` legacy. | Test hiện có của `FigmaDesignSections.test.tsx` phải vẫn pass |
| P1-2 | **Gộp section:** mỗi section chỉ một bản (`Typography`, `Appearance`=Fill+Stroke+Corner, `Effects`, `Position`, `Size`). Chọn bản "Modern" về giao diện, giữ API `options` của bản cũ (`fill:false`, `radiusFallback`…). Xoá các wrapper `InspectorSectionModern`, `Modern*Group`. | `DesignSections.tsx` và `FigmaDesignSections.tsx` được tách lại thành `sections/*.tsx`, mỗi file dưới 300 dòng |
| P1-3 | **Một tầng collapsible:** `DesignGroup` là tầng duy nhất có thể thu gọn, block con chỉ là tiêu đề nhỏ (`InspectorSubsection`). Bỏ block "Bố cục" lồng trong group "Bố cục". | Ít click hơn, cuộn ngắn hơn |
| P1-4 | **Chuyển nhóm C sang khung chung**, theo thứ tự ưu tiên: (1) RECTANGLE/ELLIPSE/TRIANGLE/LINE vì đang ở palette chính, (2) LED/INDICATOR, TANK, GAUGE/LINEAR_GAUGE, NUMERIC_VALUE, (3) thiết bị công nghiệp, (4) NAVIGATION/POPUP_BUTTON, POPUP, DATETIME… Mỗi type chỉ khai báo block "Nội dung" riêng. | Sau bước này `LegacyDesignPanel` chỉ còn phục vụ type thật sự hiếm. Trùng với S3-08/S3-10. |
| P1-5 | **Inspector đa chọn** (`MultiWidgetPropertyPanel`) dùng cùng control và section, hiện "Mixed" thống nhất. | |
| P1-6 | **Snapshot/visual test**: render tab Design của mỗi type trên palette và chụp ảnh (Playwright đã có Chromium) để phát hiện lệch style. | Dùng làm hàng rào chống hồi quy cho các bước sau |

### P2: Widget theme cho canvas (1–1,5 tuần)

| ID | Việc | Ghi chú |
|---|---|---|
| P2-1 | Tạo `widgets/theme/widget-theme.ts`: token `surface`, `surfaceMuted`, `border`, `text`, `textMuted`, `accent`, `track`, `radius.{sm,md,lg}`, `font.{label,value,caption}`, `status.{ok,warning,alarm,off,unknown}`. Xuất ra CSS variables `--w-*` trong `designer.css` cho light/dark. | Dùng chung cho designer, preview và runtime |
| P2-2 | Thay hex và `slate-*` trong `ControlWidgets`, `DashboardWidgets`, `IndicatorWidget`, `GaugeWidget`, `IndustrialWidgets`, `DataWidgets`, `ButtonWidget`, các chart bằng token. Config người dùng (`color`, `fill`…) vẫn ghi đè được token. | Có test: renderer không chứa hex literal ngoài file theme (lint rule `no-restricted-syntax` hoặc test grep) |
| P2-3 | **Màu trạng thái thống nhất**: một hàm `statusColor(state)` dùng chung cho LED, thiết bị, SCADA symbol, TAG_TABLE và badge chất lượng. | Đi cùng State mapping (S3-04) |
| P2-4 | **Lưới kích thước mặc định**: control cao 40 (sm), 48 (md); chữ nhãn 12px, giá trị 14–16px, badge ≥ 11px. Cập nhật `defaultSize` trong `palette.constants.ts`. | Không đổi kích thước widget đã lưu |
| P2-5 | **Theme cấp dự án (tuỳ chọn)**: cho phép đặt accent, radius, font trong cài đặt dự án và đẩy vào CSS variables khi render. | Cần thêm field trong project settings (BE) nên để sau P2-1..4 |
| P2-6 | **Một ngôn ngữ hình ảnh thiết bị**: MOTOR/PUMP/VALVE/FAN… render bằng symbol SCADA SVG, `IndustrialWidgets` chỉ còn là adapter. | Trùng S3-05 (preset thiết bị) |

### P3: Khả dụng khi thiết kế (song song với P2, khoảng 1 tuần)

- **Palette** (S3-01/02): nhóm thu gọn Cơ bản / Hình / Điều khiển / Hiển thị / Biểu đồ / Bảng / Thiết bị. Ô tìm kiếm có sẵn. Gộp các cặp trùng thành variant (RADIO→RADIO_GROUP, LED+INDICATOR, GAUGE/LINEAR_GAUGE/PROGRESS_BAR, PUSH/TOGGLE/NAVIGATION→BUTTON `behavior`). Mỗi item có thumbnail xem trước thật.
- **Preview trạng thái ngay trong inspector**: segmented "Xem trước: Bình thường / Chạy / Cảnh báo / Lỗi / Mất dữ liệu" để kiểm màu mà không cần tag thật.
- **Copy/paste style** (Ctrl+Alt+C/V) và "Áp style cho mọi widget cùng loại", giúp nhanh chóng đồng nhất màn hình cũ.
- **Style preset** cho TEXT (Tiêu đề / Nhãn / Giá trị / Đơn vị) và BUTTON (Primary / Secondary / Nguy hiểm), lấy từ theme token.
- **Icon picker** cho BUTTON (S3-09). **State mapping editor** (S3-04) có color picker.
- **Field hint và empty state**: mọi field phức tạp có `InspectorHint`; tab Design không bao giờ trống (HTML, LANGUAGE_SELECTOR…).

### P4: Nền tảng (sau P1–P3, tương ứng S4 cũ)

Thêm registry định nghĩa widget (props, kind, group, bindable, default theo theme), cho inspector dựng tự động từ registry và bỏ hẳn `LegacyDesignPanel`. Khi P1 đã có bộ control và section duy nhất, bước này chỉ còn là việc "ánh xạ khai báo sang control".

---

## 4. Thứ tự đề xuất và ghép với lộ trình cũ

```
Tuần 1 : P0 (toàn bộ) + P1-1, P1-2
Tuần 2 : P1-3..P1-6  (kèm S3-08, S3-10)
Tuần 3 : P2-1..P2-4  (kèm S3-04 state mapping)
Tuần 4 : P3 palette/variant (S3-01/02), preset thiết bị (S3-05, P2-6), copy style
Sau đó : P2-5 theme dự án, P4 registry (S4-01..04)
```

S2-05..S2-09 (ghi tag từ control, chất lượng dữ liệu) thuộc phần runtime, có thể chạy song song vì ít đụng file inspector. Riêng `ControlWidgets.tsx` bị cả S2-05 và P2-2 sửa, nên **làm S2-05 trước rồi mới token hoá**.

## 5. Đo kết quả

- Số loại inspector: 3 → 1. Số bản cài đặt ô số/màu: 2/3 → 1/1.
- Hex literal và `slate-*` trong `widgets/components` (trừ `scada/`, `OpcUaDashboardWidget` và theme): khoảng 300 → 0.
- Biến thể class nhãn trong inspector: khoảng 15 → 2.
- Snapshot tab Design của mọi type trên palette giống nhau về khung (thứ tự group, chiều cao control).
- Kiểm thử tay với 3–5 người dùng: thời gian tạo một màn hình mẫu (bồn, bơm, nút Start/Stop, KPI, trend) và số lần phải tìm field.

## 6. Rủi ro và giới hạn

- Có thay đổi chưa commit ở `WidgetDesignPanel.tsx`, `ScadaSymbolControls.tsx`, `palette.constants.ts` và các file SCADA. Nên commit hoặc chốt chúng trước khi bắt đầu P1 để tránh conflict.
- Đổi token có thể làm màn hình đã lưu đổi màu nếu widget dựa vào default. Cách xử lý: token light mặc định giữ đúng giá trị hex hiện tại (`#2563eb`…), chỉ thay cách lấy giá trị.
- Chưa kiểm trên trình duyệt. Một số nhận định về độ cao/khoảng cách cần xác nhận bằng ảnh chụp ở P1-6.
