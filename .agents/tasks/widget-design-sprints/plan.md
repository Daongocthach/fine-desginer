# Đồng nhất style và khả dụng widget ở tab Thiết kế: kế hoạch chi tiết

Nguồn: `.agents/tasks/widget-design-consistency-plan.md` (bản tổng quan) và các file `widget-ux-review.md`, `widget-sprints/plan.md`, `widget-sprints/checklist.json`. Trạng thái từng task nằm trong `checklist.json` cạnh file này.

Phạm vi:
- **Có:** inspector tab Design (`designer-web/src/features/designer/components/**`), giao diện renderer widget (`designer-web/src/features/widgets/components/**`) và palette.
- **Không:** binding, ghi tag, runtime. Phần đó do S2/S3 của `widget-sprints` phụ trách.

---

## 0. Hiện trạng đã xác nhận (12/10/2026, HEAD `42626df` cùng thay đổi chưa commit)

### 0.1 Ba cách dựng tab Design

Bộ chọn panel: `WidgetPropertyPanel.tsx:68`. Nếu type thuộc `CONTEXTUAL_DESIGN_TYPES` thì dùng `WidgetDesignPanel`, nếu không thì dùng `LegacyDesignPanel`.

| Nhánh | Type | Nhóm Bố cục | Nhóm Kiểu | Nhóm Hiệu ứng | Field nội dung |
|---|---|---|---|---|---|
| **M**: Modern | PANEL/GROUP/FRAME/CONTAINER, ICON, TEXT, DATETIME | `PositionSection` + `DimensionsSection` (hoặc `AutoLayoutSectionModern`) | `AppearanceSectionModern` (độ mờ, bo góc), `FillSectionModern`, `StrokeSectionModern`, `TypographySectionModern` | `EffectsSectionModern` (Segmented) | `TextControl`… |
| **O**: DesignSections cũ | BUTTON, PUSH_BUTTON, SWITCH, NUMERIC/TEXT_INPUT, SELECT, RADIO/RADIO_GROUP/CHECKBOX/CHECKBOX_GROUP, PROGRESS_BAR, 6 loại chart, TAG_TABLE, DATA_TABLE, IMAGE | `LayoutSection` (cùng Position/Dimensions) | `TypographySection`, `AppearanceSection` (fill, border, radius gộp làm một) | `EffectsSection` (Select) | `TextControl`… |
| **L**: Legacy | Khoảng 30 type còn lại, trong đó RECTANGLE/ELLIPSE/TRIANGLE/LINE đang có trên palette chính | Position + Dimensions | Bộ Modern, kèm các block riêng "Kiểu chữ" và "Màu widget" | Modern | shadcn `Input`/`NumberInput`, `FontSizeField` (có `<select>` native), `ColorField` cục bộ |

Kết luận: phần khung (Bố cục/Kiểu/Hiệu ứng) chỉ có **2 phiên bản** là M và O. Phần nội dung có **2 bộ control**: InspectorControls và shadcn thô. `InspectorSection` đã tự làm phẳng section lồng nhau (`InspectorBlock`) và ẩn tiêu đề trùng với group, nên bản tổng quan cũ nói "2 tầng collapsible" là **sai** và đã được bỏ.

### 0.2 Khác biệt người dùng thấy rõ giữa M và O

| Điểm | M | O |
|---|---|---|
| Cỡ chữ | Ô số `ModernNumberField` | `CompactSelect` chọn từ danh sách (L còn có kiểu thứ 3: ô số kèm `<select>` native) |
| Line-height | % (140) | Hệ số (1.4) |
| Màu chữ | Có alpha và nút reset, key `color` | Không alpha, không reset, key `textColor` |
| Nghiêng/gạch chân/xuống dòng/… | Toggle | Chỉ có nút nghiêng (icon) |
| Fill | Block riêng, alpha nằm trong màu (`#RRGGBBAA`), mặc định trong suốt, có reset | Pill màu, nhưng **% bên cạnh lại đổi `opacity` của cả widget**, không phải độ trong của nền. Đây là lỗi UX. |
| Viền | Block riêng, ô số dài 34px | Nằm chung Appearance, ô số `h-7` |
| Bóng | Segmented | Select |
| Nhãn field | `text-primary/80` | Lẫn lộn `text-primary/80` (`PropRow`) và `text-muted-foreground` |

### 0.3 Field hiển thị nhưng renderer không đọc (đã kiểm bằng grep)

- BUTTON/PUSH_BUTTON: block Typography cho chọn **font và độ đậm**, nhưng `ButtonWidget.tsx` không đọc `fontFamily/fontWeight` (cứng `font-semibold`, dòng 107).
- Không renderer nào ngoài TEXT/bảng (`resolveTextStyle`) đọc `fontFamily`, `fontWeight`, `fontStyle`, `lineHeight`, `letterSpacing`.
- RECTANGLE/ELLIPSE/TRIANGLE: inspector có fallback fill `#1e293b`, renderer lại dùng `transparent` (`ShapeWidget.tsx:7` so với `WidgetPropertyPanel.tsx:389`).
- GAUGE: inspector có fallback textColor `#e2e8f0`, renderer **bỏ qua đúng giá trị đó** (`GaugeWidget.tsx:13`).

### 0.4 Renderer

- `text(config.x, '#hex')` là cách lấy màu fallback phổ biến. Các hex gặp nhiều nhất: `#2563eb` ×13, `#94a3b8` ×9.
- Màu trạng thái lệch nhau: LED bật `#22c55e`, thiết bị chạy `#10b981`, SWITCH bật `#10b981`, lỗi `#ef4444`/`#dc2626`.
- **108 class `dark:` trong renderer** (ControlWidgets 38, Dashboard 27, DataWidgets 12, DataTable 10…). Hệ quả: widget trên canvas đổi màu theo theme của *ứng dụng designer*, trong khi nền màn hình HMI do người dùng tự cấu hình (`screen.background`). Người thiết kế ở dark mode thấy khác với operator ở light mode.
- Bo góc, cỡ chữ `text-[9px]…[11px]` và `slate-*` được gán tuỳ ý (xem bản tổng quan §1.2).

### 0.5 Thay đổi đang dở của người dùng (không đụng tới cho đến khi được commit)

`DataBindingPanel.tsx`, `inspector/WidgetDesignPanel.tsx`, `inspector/ScadaSymbolControls.tsx`, `palette.constants.ts`, `DashboardWidgets.tsx`, `ScadaSymbolView.tsx`, `scada-*.utils.ts`, locale vi/en/zh, cùng các file mới `ScadaLevelView*`, `ScadaPlainImage.tsx`, `scada-tank-level.utils.ts`.

---

## 1. Quyết định (implementer không chọn lại)

- **U1. Bộ control chuẩn** nằm trong `inspector/InspectorControls.tsx`: `TextControl`, `NumberControl` (bọc `FigmaNumberField`), `ColorControl` (logic `ColorWithAlphaField`: alpha trong màu và có reset), `SelectControl`/`CompactSelect`, `SegmentedControl`, `ToggleControl`, `FontSizeControl` (mới), `IconControl` (mới, mở `IconPickerDialog`). Các bản còn lại bị xoá: `ModernNumberField`, `ColorWithAlphaField` (chuyển vào `ColorControl`), `ColorField` và `FontSizeField` của legacy, `InspectorToggle` (thành alias của `ToggleControl`), `InspectorSectionModern`.
- **U2. Kích thước:** control trong inspector cao **h-8.5 (34px)**, vì đây là giá trị đang chiếm đa số (`FigmaNumberField`, `TextControl`, `SelectTrigger`), `rounded-lg border-input/80 bg-field/70 text-xs`. Bỏ mọi override `h-7` trên field. Riêng nút icon trong SegmentedControl giữ h-7. Cập nhật `STYLE_GUIDE.md` theo đúng giá trị này, không đổi sang h-8.
- **U3. Nhãn:** một hằng `INSPECTOR_LABEL_CLASS = 'block truncate text-[11px] font-medium text-muted-foreground select-none'` và một hằng `INSPECTOR_BLOCK_TITLE_CLASS` (giữ class hiện tại của `InspectorBlock`). Không dùng `text-primary/80` cho nhãn.
- **U4. Khung tab Design chuẩn**, gồm 4 group theo thứ tự cố định: **Nội dung → Bố cục → Kiểu → Hiệu ứng & nâng cao**.
  - Bố cục = Position + Size (hoặc AutoLayout cho container) + block bố cục riêng của type.
  - Kiểu = [Typography] + [block màu riêng của type] + Appearance (độ mờ, bo góc) + Fill + Stroke.
  - Hiệu ứng = Shadow + [Advanced riêng của type].
  - Mọi type dùng chung các component `StandardLayoutGroup`, `StandardStyleGroup`, `StandardEffectsGroup` với option bật/tắt block (`fill:false`, `stroke:false`, `radius:false`…). Bộ section "Modern" trở thành bộ duy nhất. `DesignSections.tsx` chỉ giữ `AdvancedSection`.
- **U5. Fill:** alpha nằm trong màu (`#RRGGBBAA`). Độ mờ cả widget là field riêng trong Appearance. Bỏ cách "% cạnh màu nền = opacity widget" của bản O. Dữ liệu cũ không đổi, vì cùng key `background`/`opacity`.
- **U6. Typography theo capability:** `TypographySection({ config, onConfigChange, fallback, colorKey, capabilities })`.
  - `capabilities: 'full'` dùng cho TEXT, ô bảng: giữ nguyên `TypographySectionModern`.
  - `capabilities: 'basic'` gồm font, độ đậm, cỡ, màu, căn ngang (tuỳ chọn), nghiêng.
  - Chỉ hiện capability mà renderer đọc. Renderer được bổ sung để đọc đủ nhóm `basic` qua helper chung (task D1-05).
- **U7. Một nguồn mặc định:** fallback hiển thị trong inspector phải lấy từ **cùng một hằng** mà renderer dùng (`widgets/theme/hmi-theme.ts`, xem U8). Không hardcode hex trong inspector.
- **U8. HMI theme tách khỏi theme ứng dụng.** Giao diện widget **không** dùng `dark:` của app. Widget đọc CSS variables `--hmi-*` từ wrapper `HmiThemeScope` đặt ở gốc canvas designer, Preview và Runtime. Giai đoạn này chỉ có theme `light`, giá trị bằng đúng hex mặc định hiện tại nên không đổi hình ảnh. Theme `dark` cùng cài đặt theo dự án là task D2-09 (cần migration, **chờ chốt**).
  - Hệ quả có chủ đích: designer ở dark mode sẽ hiện widget giống hệt runtime, tức không còn đổi màu theo app.
  - Phần nền và viền canvas của designer vẫn theo app theme.
- **U9. Màu trạng thái chuẩn** (light):

  | Trạng thái | Mã màu |
  |---|---|
  | ok/chạy | `#10b981` |
  | warning | `#f59e0b` |
  | alarm | `#ef4444` |
  | off/dừng | `#64748b` |
  | noData/bad | `#94a3b8` |
  | accent | `#2563eb` |
  | track | `#cbd5e1` |

  Ngoại lệ có thay đổi hình ảnh: LED bật `#22c55e` → `#10b981`, LED tắt `#475569` → `#64748b`, Dashboard alarm `#dc2626` → `#ef4444`. Ghi vào báo cáo. Config người dùng đã đặt vẫn được ưu tiên.
- **U10. Thang chữ widget:** caption 11, label 12, body 14, value 16/20/28. Không dùng chữ dưới 11px trong renderer.
- **U11. Không migrate `widgets.config`.** Không đổi tên key ở giai đoạn này: `textColor` và `color` của TEXT giữ nguyên, Typography nhận `colorKey`. Việc đổi tên key thuộc S4-05.

## 2. Quy tắc thực thi

- Làm trực tiếp trên `/Users/finepro/Workspace/fine-designer`. Không `git add/commit/push/stash/checkout/reset`. Không đọc `.env`. Không sửa `dist/`, `node_modules/`, `*.tsbuildinfo`.
- **Điều kiện bắt đầu:** người dùng đã commit các file ở §0.5. Task nào đụng file trong danh sách đó phải chờ.
- Chuỗi UI mới đi qua `t()` và có key ở cả `vi.ts`, `en.ts`, `zh.ts`. Không thêm fallback tiếng Việt trong `t(key, '…')`.
- Chỉ format file mình sửa: `npx prettier --write <file>`.
- Kiểm tra mỗi task: `cd designer-web && npx vitest run <đường dẫn test> && npm run validate && npm test`. Chạy `npm run build` ở task tích hợp cuối mỗi đợt.
- Test dùng `renderWithProviders` (`src/test/render.tsx`), locale mặc định `vi`.
- Xong task thì đặt `done: true` trong `checklist.json`.

---

## 3. Đợt D0: Nền tảng (khoảng 3 ngày)

### D0-01 Quy chuẩn inspector trong STYLE_GUIDE · S
Thêm mục `## Inspector (tab Thiết kế)` vào `designer-web/STYLE_GUIDE.md` với các nội dung:
- U2/U3/U4.
- Mẫu hàng: 1 cột, cặp `grid-cols-2 gap-2`, hàng toggle, hàng màu.
- Khi nào dùng Segmented (≤ 4 lựa chọn ngắn hoặc có icon) và khi nào dùng Select.
- Hành vi commit: số và chữ commit khi Enter/blur, Esc để huỷ.
- Hint (`InspectorHint`) và empty state.

Kèm 1 hình mẫu ASCII cho một tab Design hoàn chỉnh.
**Nghiệm thu:** người dùng duyệt nội dung. Mọi task sau phải tuân theo.

### D0-02 Hằng style dùng chung và nhãn thống nhất · S
- Tạo mới `inspector/inspector-styles.ts`, export `INSPECTOR_LABEL_CLASS`, `INSPECTOR_BLOCK_TITLE_CLASS`, `INSPECTOR_FIELD_CLASS` (`h-8.5 rounded-lg border-input/80 bg-field/70 text-xs`), `INSPECTOR_PAIR_CLASS` (`grid grid-cols-2 gap-2`).
- Thay `ROW_LABEL_CLASS_NAME` (`InspectorControls.tsx:15`) và mọi `<span|label className="mb-1 block text-[11px] font-medium text-primary/80 …">` trong `FigmaDesignSections.tsx` bằng hằng mới. Có thể tạo component `FieldLabel` cho gọn.
- `SelectTrigger` trong FigmaDesignSections dùng `INSPECTOR_FIELD_CLASS`.

**Files:** `inspector/InspectorControls.tsx`, `inspector/FigmaDesignSections.tsx`, `InspectorSection.tsx`, `WidgetPropertyPanel.tsx` (FontSizeField/ColorField tạm thời), `inspector/inspector-styles.ts` (mới).
**Nghiệm thu:**
- `grep -rn "text-primary/80" src/features/designer/components` không còn kết quả nào ở nhãn field. `InspectorCount` dùng `text-primary`, không phải `/80`, nên không tính.
- Test cũ pass.

### D0-03 Switch cỡ nhỏ, gộp hai kiểu hàng toggle · S
- Thêm `size?: 'default' | 'sm'` vào `common/components/ui/switch.tsx`. Cỡ sm là `h-5 w-9`, thumb `size-4`, dịch `translate-x-4`.
- `ToggleControl` dùng `size="sm"` và bỏ `scale-75` (`InspectorControls.tsx:229`). Làm tương tự ở `DataTableDesign.tsx:282`.
- `InspectorToggle` (`InspectorSection.tsx:269`, nhãn `text-xs font-semibold text-foreground`) chuyển thành re-export của `ToggleControl`.

**Nghiệm thu:**
- Test mới `switch.test.tsx`: `size="sm"` có class `h-5`. `aria-checked` đổi khi click.
- grep `scale-75` trong `designer/components` không còn kết quả.

### D0-04 Fallback inspector khớp renderer cho các type legacy · S
- Sửa `LegacyDesignPanel` (`WidgetPropertyPanel.tsx`):
  - shape `fill` dùng fallback `transparent`, `stroke` `#475569` (khớp `ShapeWidget.tsx:6-7`).
  - GAUGE textColor: bỏ fallback `#e2e8f0`, dùng màu chữ mặc định của renderer.
  - LED/INDICATOR dùng `#22c55e`/`#475569`/`#94a3b8` (khớp `IndicatorWidget.tsx:36-38`).
  - Thiết bị dùng `#10b981`/`#64748b`/`#ef4444`/`#94a3b8` (khớp `IndustrialWidgets.tsx:70-73`).
- Tạm thời các giá trị này là hằng export từ chính file renderer. D2-01 sẽ chuyển sang theme.

**Nghiệm thu:** test mới `legacy-fallbacks.test.tsx`: với mỗi type ở trên, màu hiển thị trong inspector (thuộc tính `aria-label` của pill và text hex) bằng màu renderer vẽ khi config trống.

### D0-05 i18n inspector · M (chờ `DataBindingPanel.tsx` được commit)
- `DataBindingPanel.tsx:179,212,213,298,330,455,471`: chuyển sang `t()`.
- Thay `prompt()` (`:513`) bằng `ForceValueDialog` (shadcn `Dialog` + `Input`, Enter để lưu, Esc để huỷ).
- Bỏ fallback tiếng Việt trong 131 lời gọi `t(key, '…')` ở `designer/components`. Trước khi bỏ, kiểm tra key đã có ở cả 3 locale và thêm key còn thiếu.
- Test chống tái phạm `src/i18n/no-inline-fallback.test.ts`: đọc mọi `*.tsx` dưới `src/features/designer/components` bằng `fs`, fail nếu regex `t\('[^']+',\s*'[^']*[^\x00-\x7F]` khớp.

**Nghiệm thu:** test trên pass, `DataBindingPanel.test.tsx` cập nhật theo chuỗi i18n.

### D0-06 Tích hợp D0 · S
Chạy `npm run validate && npm test && npm run build`, ghi `report-d0.md`.

---

## 4. Đợt D1: Hợp nhất inspector (khoảng 7–8 ngày)

### D1-01 Một ô số · M
- `FigmaNumberField` là bản chuẩn. Bổ sung các hành vi `ModernNumberField` có mà nó còn thiếu (so từng hàm `handleIncrement`, kéo scrub, giữ phím).
- Bảo đảm đủ các hành vi:
  - precision theo `step`;
  - ↑/↓ để tăng/giảm, Shift để nhân ×10;
  - Enter/blur để commit, **Esc trả về giá trị cũ**;
  - clamp min/max;
  - `disabled`;
  - hiện "Mixed" khi `value` là `undefined` (cho đa chọn).
- Thay 25 chỗ dùng `ModernNumberField` trong `FigmaDesignSections.tsx`, sau đó xoá `ModernNumberField`.

**Files:** `FigmaField.tsx`, `inspector/FigmaDesignSections.tsx`, `FigmaField.test.tsx`.
**Nghiệm thu:** `FigmaField.test.tsx` có thêm các case Esc, Shift+↑, precision 0.05, placeholder Mixed. `FigmaDesignSections.test.tsx` pass.

### D1-02 Một ô màu · M
- `ColorControl({ label, value, fallback, onChange, onClear?, alpha?: boolean })` nhận logic của `ColorWithAlphaField` (`splitColor`/`joinColor` chuyển sang `inspector/color-value.utils.ts`, có test riêng).
- `alpha=false` thì ẩn ô %.
- Các chỗ phải thay:
  - `ColorWithAlphaField` (4 chỗ trong WidgetDesignPanel, Fill/Stroke/Typography);
  - `ColorControl` cũ (13 chỗ);
  - `ColorField` legacy.
- Riêng `AppearanceSection` cũ (fill kèm `opacity`) sẽ biến mất ở D1-06.

**Nghiệm thu:**
- `color-value.utils.test.ts` gồm các case `#abc`, `#RRGGBBAA`, `rgba()` và `transparent`.
- Mọi hàng màu trong inspector có nút reset khi có `onClear`.

### D1-03 Một ô cỡ chữ · S
`FontSizeControl`: ô số (FigmaNumberField, min 6, max 256, unit px) cùng nút mở `DropdownMenu` chứa danh sách preset `FONT_SIZE_PRESETS`. Không dùng `<select>` native. Thay `FontSizeField` (legacy), `CompactSelect` cỡ chữ (Typography O) và ô cỡ trong TypographySectionModern.
**Nghiệm thu:** chọn preset 24 thì gọi `onChange(24)`. Gõ 13 rồi Enter thì gọi `onChange(13)`. grep `<select` trong `designer/components` không còn kết quả.

### D1-04 Bộ section chuẩn và tách file · M
- Tạo thư mục `inspector/sections/` với các file:
  - `PositionSection.tsx`, `SizeSection.tsx` (từ `DimensionsSection`), `AutoLayoutSection.tsx`;
  - `TypographySection.tsx` (U6);
  - `AppearanceSection.tsx` (độ mờ, bo góc), `FillSection.tsx`, `StrokeSection.tsx`, `ShadowSection.tsx`;
  - `StandardGroups.tsx` (`StandardLayoutGroup`, `StandardStyleGroup`, `StandardEffectsGroup`).
- Nội dung chuyển nguyên từ `FigmaDesignSections.tsx` và đổi tên bỏ hậu tố `Modern`. `FigmaDesignSections.tsx` chỉ còn re-export tạm thời để không vỡ import, và bị xoá ở D1-09.
- Option của `StandardStyleGroup`:
  ```ts
  {
    typography?: TypographyProps | false
    fill?: false | { fallback: string }
    stroke?: false
    radius?: false | { fallback: number }
    opacity?: false
    children?: ReactNode // block màu riêng của type
  }
  ```
- Option của `StandardEffectsGroup`: `{ advanced?: ReactNode; configured?: boolean }`.

**Nghiệm thu:** mỗi file dưới 350 dòng. `FigmaDesignSections.test.tsx` được chuyển và pass.

### D1-05 Renderer đọc font cơ bản · M
- Thêm `basicFontStyle(config, fallback)` vào `widgets/utils/text-style.utils.ts`. Hàm trả `{ fontFamily, fontWeight, fontStyle, fontSize, color }` từ `fontFamily`, `fontWeight`, `fontStyle`, `fontSize` và `textColor` (hoặc `colorKey`).
- Áp dụng cho:
  - `ButtonWidget` (bỏ `font-semibold` cứng, mặc định weight 600);
  - nhánh NUMERIC_INPUT/TEXT_INPUT/SELECT/SWITCH label/CHECKBOX/RADIO_GROUP trong `ControlWidgets.tsx`;
  - `IndicatorWidget` label;
  - NUMERIC_VALUE và PROGRESS_BAR trong `DashboardWidgets.tsx`;
  - DATETIME.

**Nghiệm thu:**
- Test `text-style.utils.test.ts` cho `basicFontStyle`.
- `widget-styles.test.tsx` có thêm case: BUTTON với `fontWeight:400, fontFamily:'Roboto Mono'` thì `style` có đúng hai giá trị đó.
- Snapshot mặc định không đổi (weight 600 cho BUTTON).

**Lưu ý:** `ControlWidgets.tsx` cũng bị S2-05 sửa. Phải làm D1-05 **sau** S2-05, hoặc chỉ sửa phần style và tránh vùng logic ghi.

### D1-06 Chuyển nhóm O sang khung chuẩn: control · M
- `ButtonDesign`, `SwitchDesign`, `InputDesign`, `SelectionControlDesign` dùng `StandardLayoutGroup`, `StandardStyleGroup` (với `typography: { capabilities: 'basic', colorKey: 'textColor', align: <BUTTON> }`) và `StandardEffectsGroup`.
- Fill fallback lấy từ hằng renderer (U7): BUTTON primary `#2563eb`, secondary `#1e293b`.
- Block "Màu trạng thái" (hover/pressed/disabled của BUTTON, active/inactive của SWITCH…) đặt làm `children` của StandardStyleGroup với tiêu đề `designer.inspector.groups.stateColors`.

**Files:** `inspector/WidgetDesignPanel.tsx`, tách sang `inspector/types/ButtonDesign.tsx`, `SwitchDesign.tsx`, `InputDesign.tsx`, `SelectionControlDesign.tsx`.
**Nghiệm thu:** `WidgetDesignPanel.test.tsx` pass. Test mới kiểm thứ tự `data-inspector-section` cho mỗi type là `design.content… → design.layoutGroup → design.styleGroup → design.effectsGroup`.

### D1-07 Chuyển nhóm O sang khung chuẩn: hiển thị và dữ liệu · M
Áp dụng cùng cách cho `ProgressDesign`, `ChartDesign`, `TableDesign`, `DataTableDesign`, `ImageDesign` (`fill:false`). Bỏ fallback tiếng Việt trong ChartDesign. Xoá `LayoutSection`, `TypographySection`, `AppearanceSection`, `EffectsSection` khỏi `DesignSections.tsx`, chỉ giữ `AdvancedSection`.
**Nghiệm thu:**
- grep `from './DesignSections'` chỉ còn import `AdvancedSection`.
- Test `DataTableDesign.test.tsx`, `TableCellPanel.test.tsx`, `chart-widgets.test.tsx` pass.

### D1-08 Nội dung legacy dùng control chuẩn, thêm IconControl · M
- Trong `LegacyDesignPanel`, các helper đổi như sau:
  - `text()` → `TextControl`;
  - `num()` → `NumberControl`;
  - `color()` → `ColorControl`;
  - `InspectorToggle` → `ToggleControl`.
- Các block "Kiểu chữ" và "Màu widget" của legacy chuyển sang `StandardStyleGroup` (typography basic + children).
- `IconControl` (nút preview icon cùng tên icon, mở `IconPickerDialog`) thay ô gõ tên ở BUTTON (`icon`), PANEL (`titleIcon`) và NAVIGATION/POPUP_BUTTON (`icon`). Việc này hoàn thành luôn S3-09.

**Nghiệm thu:**
- `WidgetPropertyPanel.test.tsx` pass.
- Test IconControl: chọn icon "Play" thì gọi `onConfigChange({icon:'play'})`.
- Trong `LegacyDesignPanel` không còn import `Input`/`NumberInput` từ `ui/`.

### D1-09 Test nhất quán inspector và dọn file · M
- Test mới `inspector/inspector-consistency.test.tsx`. Với mỗi type trong `DEFAULT_PALETTE ∪ EXTENDED_PALETTE_ITEMS ∪ CONTEXTUAL_DESIGN_TYPES`, render `WidgetPropertyPanel tab="design"` với config mặc định của palette, rồi assert:
  1. group xuất hiện đúng thứ tự U4, không có group rỗng;
  2. mọi `textbox`/`spinbutton`/`combobox`/`switch` có accessible name;
  3. không phần tử nào có class `text-primary/80`, `scale-75`, `h-7` trên field, hay thẻ `<select>`;
  4. mọi nhãn field dùng `INSPECTOR_LABEL_CLASS`.
- Xoá `FigmaDesignSections.tsx` (re-export), `InspectorSectionModern` và `Modern*Group`.
- Tách `WidgetDesignPanel.tsx` (1648 dòng) theo type vào `inspector/types/`. File điều phối còn dưới 200 dòng.

**Nghiệm thu:** test mới pass cho mọi type.

### D1-10 Inspector đa chọn · S
`MultiWidgetPropertyPanel.tsx` dùng `StandardLayoutGroup`, `StandardStyleGroup` và `StandardEffectsGroup` ở chế độ "mixed" (giá trị khác nhau thì để `undefined`, placeholder "Mixed"). Bỏ mọi control riêng của file này.
**Nghiệm thu:** test chọn 2 widget có `radius` khác nhau thì ô bo góc trống, placeholder "Mixed". Đặt 8 thì cả hai nhận `radius:8`.

### D1-11 Tích hợp D1 · S
Chạy validate, test, build, rồi chụp ảnh tay tab Design của 10 type tiêu biểu ở light/dark của app và ghi `report-d1.md`. Nếu có thể, thêm script Playwright (Chromium có sẵn trong môi trường) ở `designer-web/scripts/inspector-screens.mjs`. Script này **không** thêm vào `package.json` nếu người dùng chưa đồng ý.

---

## 5. Đợt D2: HMI theme cho renderer (khoảng 7 ngày)

### D2-01 Token HMI · M
- Tạo mới `widgets/theme/hmi-theme.ts` gồm:
  - `HmiThemeTokens`: `surface`, `surfaceMuted`, `border`, `text`, `textMuted`, `accent`, `accentHover`, `accentPressed`, `onAccent`, `track`, `disabled`, `status.{ok,warning,alarm,off,noData}`, `chart.series[8]`, `radius.{sm:4,md:6,lg:10}`, `font.{caption:11,label:12,body:14,value:16}`;
  - `HMI_THEMES.light`, với giá trị theo U9 và các hex hiện tại;
  - `hmiCssVars(tokens)` trả object `--hmi-*`;
  - `hmiVar(name)` trả `var(--hmi-name, <hex light>)`.
- `globals.css` `@theme`: thêm `--color-hmi-surface: var(--hmi-surface)`… để dùng được class `bg-hmi-surface`, `text-hmi-text-muted`, `border-hmi-border`.
- Component `HmiThemeScope` (`widgets/theme/HmiThemeScope.tsx`) đặt CSS vars lên `div`.

**Nghiệm thu:** `hmi-theme.test.ts`: mọi token có giá trị, `hmiVar('accent')` trả đúng chuỗi var kèm fallback.

### D2-02 Gắn scope ở canvas, preview và runtime · S
Bọc `HmiThemeScope` quanh nội dung màn hình ở `DesignerCanvas.tsx`, `PreviewPage.tsx`, `RuntimeWidgetCanvas.tsx` và `RuntimePopupDialog.tsx`.
**Nghiệm thu:** test render DesignerCanvas: phần tử gốc màn hình có style `--hmi-accent`.

### D2-03 Helper màu và nối fallback inspector vào theme · S
- `widgets/theme/hmi-color.ts`: `themed(value, token)` trả `value` nếu là chuỗi không rỗng, nếu không trả `hmiVar(token)`.
- `designer/utils/hmi-fallback.ts`: `fallbackHex(token)` trả hex của light theme, dùng làm `fallback` cho mọi `ColorControl` (U7).
- Đổi các hằng tạm của D0-04 sang token.

### D2-04 Token hoá control · M (sau S2-05)
- `ControlWidgets.tsx`, `ButtonWidget.tsx`:
  - thay `'#2563eb'` thành `themed(…,'accent')`, `'#94a3b8'` thành `track`/`noData`, `'#ffffff'` thành `onAccent`;
  - thay `slate-*` và `dark:*` bằng class `hmi-*`;
  - bo góc theo `radius.md` (U10).
- Badge/label nào dưới 11px thì nâng lên `font.caption`.

**Nghiệm thu:**
- `widget-styles.test.tsx`, `runtime-controls.test.tsx`, `widget-fallbacks.test.tsx` pass. Assertion hex nếu có thì cập nhật thành chuỗi var.
- Không còn `dark:` trong 2 file.

### D2-05 Token hoá hiển thị và thiết bị · M
Áp dụng như D2-04 cho `DashboardWidgets`, `IndicatorWidget`, `GaugeWidget`, `IndustrialWidgets`, `DataWidgets`, `DataTableWidget`, `ShapeWidget`, `TextWidget`, `SampleData`, `ChartStatusBadge`.
**Nghiệm thu:** như D2-04.

### D2-06 Token hoá chart · S
`BarChartWidget`, `LineChartWidget`, `PieChartWidget`, `ScatterChartWidget`: lưới, trục, nhãn và màu series mặc định lấy từ `chart.series`. Màu do người dùng đặt cho series được giữ nguyên.
**Nghiệm thu:** `chart-widgets.test.tsx`, `chart-data-regressions.test.tsx` pass.

### D2-07 Màu trạng thái chung · S
- Tạo `widgets/theme/hmi-status.ts` với hàm `statusColor(status: 'ok'|'warning'|'alarm'|'off'|'noData', config)`. Nếu config có override (`runningColor`, `colorOn`, `alarmColor`…) thì dùng override, nếu không thì dùng token.
- Dùng cho LED/INDICATOR, thiết bị, ngưỡng của NUMERIC_VALUE, chất lượng của TAG_TABLE và `LiveDataStatusBadge` nếu phù hợp.

**Nghiệm thu:** test bảng: mỗi widget ở cùng một trạng thái cho cùng một màu khi config trống.

### D2-08 Hàng rào chống hardcode · S
- Test `widgets/theme/no-hardcoded-style.test.ts` quét `src/features/widgets/components/*.tsx` (trừ `scada/`, `OpcUaDashboardWidget.tsx`, `*.test.tsx`) và fail nếu gặp:
  - `'#[0-9a-fA-F]{3,8}'`;
  - `\bdark:`;
  - `\bslate-\d`;
  - `text-\[(?:[0-9]|10)px\]`.
- Hai file bị trừ ra được ghi lý do trong test.

**Nghiệm thu:** test pass sau D2-04..07.

### D2-09 Theme dark và cài đặt theo dự án · L (**chờ chốt**)
- Thêm `HMI_THEMES.dark`.
- Thêm cột `projects.hmi_theme` (`'light'|'dark'`, mặc định `light`): migration `database/migrations/0xx_add_project_hmi_theme.sql`, Prisma, DTO và API project.
- Thêm select trong `ProjectSettingsTab.tsx`.
- `HmiThemeScope` đọc giá trị từ project.
- Làm theo luồng full-stack trong `AGENTS.md` gốc.

### D2-10 Tích hợp D2 · S
Chạy validate, test, build. So sánh ảnh trước và sau của 1 màn hình mẫu có đủ loại widget. Liệt kê các thay đổi hình ảnh có chủ đích theo U9. Ghi `report-d2.md`.

---

## 6. Đợt D3: Khả dụng khi thiết kế (khoảng 5–6 ngày, chạy song song với D2 sau D1)

### D3-01 Palette theo nhóm, có tìm kiếm · M
Ánh xạ sang S3-01 của `widget-sprints`, làm luôn ở đây.
- Sidebar hiển thị nhóm thu gọn theo `category`: Cơ bản, Hình, Điều khiển, Hiển thị, Biểu đồ, Bảng, Thiết bị, Symbol. Trạng thái mở/đóng được nhớ.
- Có ô tìm kiếm theo tên đã dịch.
- Đưa các type ẩn đáng dùng vào nhóm phù hợp: LED, NUMERIC_VALUE, TANK, GAUGE, MOTOR/PUMP/VALVE, NAVIGATION_BUTTON, POPUP, DATETIME.

**Files:** `DesignerSidebar.tsx`, `palette.constants.ts` (chờ commit), locale.
**Nghiệm thu:** `DesignerSidebar.test.tsx`: gõ "bơm" thì chỉ còn PUMP. Thu gọn nhóm thì reload vẫn giữ trạng thái.

### D3-02 Xem trước trạng thái trong designer · M
- Thêm `designPreviewState: 'normal'|'ok'|'warning'|'alarm'|'noData' | null` theo widget trong designer store. Giá trị này **không lưu** vào config.
- Thêm Segmented "Xem trước" đầu nhóm Kiểu cho các type có trạng thái (LED, thiết bị, SWITCH, TOGGLE, NUMERIC_VALUE có ngưỡng, ICON SCADA).
- `WidgetRenderer` ở chế độ designer nhận state này và ghi đè giá trị mẫu tương ứng.

**Nghiệm thu:** chọn "Lỗi" thì LED/MOTOR đổi sang `status.alarm`. Chuyển widget khác hoặc lưu màn hình thì config không đổi.

### D3-03 Sao chép và dán style · M
- `designer/utils/style-clipboard.utils.ts`: `pickStyle(widget)` lấy các key frame (`background`, `borderColor`, `borderWidth`, `borderStyle`, `radius`, `opacity`, `shadowSize`), `TEXT_STYLE_KEYS` và các key màu trạng thái cùng type.
- Thêm phím tắt Ctrl/Cmd+Alt+C/V và mục trong `CanvasContextMenu`.
- Dán sang nhiều widget đang chọn sẽ chỉ áp các key mà type đích có.

**Nghiệm thu:** test util cùng test context menu. Dán style BUTTON sang TEXT thì chỉ nhận font và màu chữ (đổi `textColor` → `color` theo `colorKey`).

### D3-04 Preset kiểu · S
- Thêm `StylePresetControl` ở đầu nhóm Kiểu:
  - TEXT: Tiêu đề, Nhãn, Giá trị, Đơn vị, Chú thích;
  - BUTTON: Chính, Phụ, Nguy hiểm, Viền.
- Preset lấy giá trị từ token HMI. Chọn preset sẽ ghi các key tương ứng.

**Nghiệm thu:** chọn "Giá trị" thì ghi `fontSize:20, fontWeight:600, color:text`.

### D3-05 Không còn tab Design trống · S
- HTML: hiện nút "Mở code" và tóm tắt.
- LANGUAGE_SELECTOR: thêm `color`, `iconSize`.
- PIPE: thêm `direction`, `flowing`.
- QUALITY_DISPLAY: thêm `target`, `tolerance`, `decimals`.
- ALARM_INFO: thêm `title`, `severity`, `message`.

Việc này hoàn thành luôn phần field của S3-08 và S3-10.
**Nghiệm thu:** `inspector-consistency.test.tsx` thêm assertion: nhóm Nội dung không rỗng với mọi type trên palette.

### D3-06 Tích hợp D3 · S
Chạy validate, test, build. Thử tay một kịch bản dựng màn hình (bồn, bơm, nút Start/Stop, KPI, trend) và ghi `report-d3.md`.

---

## 7. Phụ thuộc và lịch

```
D0-01 → D0-02 → D0-03 ─┐
D0-04 ─────────────────┼→ D0-06
D0-05 (chờ commit DBP) ┘
D0-06 → D1-01, D1-02, D1-03 → D1-04 → D1-06, D1-07 → D1-08 → D1-09 → D1-10 → D1-11
S2-05 (widget-sprints) → D1-05 → D1-06
D1-11 → D2-01 → D2-02, D2-03 → D2-04 (sau S2-05), D2-05, D2-06, D2-07 → D2-08 → D2-10
D1-11 → D3-01, D3-04, D3-05;  D2-07 → D3-02;  D1-09 → D3-03
D2-09 độc lập, chờ chốt
```

| Tuần | Việc |
|---|---|
| 1 | D0 toàn bộ, D1-01..03 |
| 2 | D1-04..08 |
| 3 | D1-09..11, D2-01..03 |
| 4 | D2-04..08, D3-01 |
| 5 | D2-10, D3-02..06 |

**Ánh xạ sang `widget-sprints/checklist.json`:**

| Task ở đây | Mục cũ được thay thế/hoàn thành |
|---|---|
| D1-08 | S3-09 |
| D3-01 | S3-01 |
| D3-05 + D0-04 | S3-08 |
| D3-05 | S3-10 (một phần) |
| D0-05 | S3-07 (phần i18n) |

Sau khi xong thì đặt `done:true` ở cả hai checklist.

## 8. Rủi ro

| Rủi ro | Giảm thiểu |
|---|---|
| Conflict với thay đổi đang dở và S2-05 | Bắt đầu sau khi commit. D1-05/D2-04 chỉ làm sau S2-05. |
| Bỏ `dark:` làm designer ở dark mode hiện widget sáng | Đây là hành vi đúng theo U8. Nêu rõ trong báo cáo và release note. |
| Đổi màu mặc định LED/alarm (U9) | Liệt kê trong báo cáo. Config đã đặt màu thì không đổi. |
| Test cũ assert hex cố định | Cập nhật sang token, không nới assertion. |
| Mất hành vi của `ModernNumberField` khi gộp | D1-01 viết test hành vi trước, gộp sau. |

## 9. Cần người dùng chốt

1. U8: widget không theo dark mode của app (khuyến nghị: đồng ý).
2. U9: thống nhất xanh "chạy" thành `#10b981` (khuyến nghị: đồng ý).
3. D2-09: có làm theme HMI dark theo dự án không, và làm khi nào.
4. D1-11: có cho thêm Playwright vào devDependencies để chụp ảnh hồi quy không.
