# P0-01 Bảng alias widget (bản để duyệt)

Ngày 13/10/2026. Đọc từ renderer hiện tại (`designer-web/src/features/widgets/components/*`), `palette.constants.ts`, `binding.utils.ts`, `binding-write.utils.ts`, `WidgetRenderer.tsx`.

Quyết định đã chốt: Q1 giữ tên type cũ làm type chuẩn. Q4 bỏ OPC_UA_DASHBOARD và CHECKBOX_GROUP. P4 chuyển hẳn thiết bị sang SCADA symbol, không có variant `classic`. P6 ưu tiên NAV_MENU trước, alarm server sau. Trend lịch sử chưa xếp lịch. P0-03 vẫn có migration 033.

Quy ước trong bảng:
- "Giữ" nghĩa là mọi key config cũ được giữ nguyên (Q6). Chỉ thêm `variantKey` và các key trong cột "Patch".
- Binding và action giữ nguyên `property`/`target`, trừ khi có ghi chú khác.

## A. Lệch so với kế hoạch (cần duyệt)

Đọc code thấy 8 điểm khác với kế hoạch gốc. Mỗi điểm có đề xuất.

1. **ROCKER_BUTTON không phải công tắc.** Renderer (`RockerButtonWidget`) là bộ −/+ có `value`, `step`, `unit`, `min`, `max` và ghi số. Đề xuất: ROCKER_BUTTON → NUMERIC_INPUT `stepper`. Variant `stepper` của P2-04 dùng lại luôn component này. SWITCH chỉ còn `switch` và `checkbox`, không làm `rocker`.
2. **BUTTON đã dùng key `variant`** (`primary`/`secondary`, quyết định màu) và `behavior: 'momentary'` (nút giữ). Vì vậy `variantKey` của BUTTON phải là `mode`. Mode `momentary` luôn đi cùng `behavior: 'momentary'`. Renderer, `isWritableControl` và `WidgetRenderer` đang đọc `behavior`, nên khi normalize và khi inspector đổi mode thì ghi cả hai key.
3. **PUSH_BUTTON chỉ là nút giữ khi `behavior === 'momentary'`.** Palette tạo PUSH_BUTTON không có `behavior`, nên nó chạy như nút thường. Đề xuất: có `behavior: 'momentary'` thì đổi sang `mode: 'momentary'`, còn không thì sang `mode: 'action'`. Như vậy hành vi không đổi.
4. **CHART đã dùng `chartType`.** Nếu không có `chartType`, không có `orientation` và có tối đa 1 series, `BarChartWidget` vẽ đường (CHART đời cũ). Đề xuất: `chartType` có các giá trị `bar | pie | donut | scatter`. Thiếu `chartType` thì giữ nguyên nhánh cũ, normalize không đụng tới.
5. **GAUGE hiện là thanh ngang**, chưa phải đồng hồ tròn. Nếu GAUGE thiếu `variant` mà mặc định là `radial` (P2-07), mọi GAUGE đã lưu sẽ đổi hình. Đề xuất: chấp nhận đây là thay đổi có chủ đích và ghi vào báo cáo P7-02. Snapshot GAUGE sẽ được cập nhật ở P2-07. Cách khác: GAUGE cũ thiếu `variant` được normalize thành `bar`, và chỉ GAUGE mới tạo mới là `radial`.
6. **LED và INDICATOR dùng chung `IndicatorWidget`**, không khác nhau gì. `config.layout: 'stacked'` cho ra kiểu đèn có nhãn. Đề xuất: `led` = layout mặc định, `lamp` = `layout: 'stacked'`. Normalize INDICATOR thiếu `variant` theo `layout`. Renderer coi `variant === 'lamp'` giống `layout === 'stacked'`. `badge` là variant mới.
7. **CHECKBOX_GROUP (Q4).** `CheckboxWidget` đã tự chuyển sang `CheckboxGroupWidget` khi có `options`. Đề xuất: CHECKBOX_GROUP → SWITCH `checkbox` giữ `options`, nhờ đó hình và dữ liệu không đổi, widget vẫn chỉ đọc như hiện tại. `screen-lint` sẽ cảnh báo "nhóm checkbox chỉ hiển thị, nên tách thành nhiều checkbox". Cách này không cần tách 1 widget thành nhiều widget khi đọc, vì normalize-on-read là ánh xạ 1:1.
8. **RADIO đơn (không có `options`) là boolean**, giống checkbox tròn. Nếu đưa vào SELECT `radio` thì giá trị đổi từ boolean sang option value. Đề xuất: RADIO có `options` → SELECT `radio`. RADIO không có `options` → SWITCH `checkbox` với patch `checkShape: 'circle'`. Đây là key mới, renderer checkbox vẽ ô tròn khi có key này. Hiện không có palette nào tạo RADIO đơn.

Ngoài ra, nhiều chỗ đang **dò `widget.type`**. Khi type cũ đã bị normalize, P2 phải cho các chỗ này đọc variant:

| Chỗ | Đang kiểm tra |
|---|---|
| `LineChartWidget.tsx:39` | `AREA_CHART` → vẽ vùng |
| `PieChartWidget.tsx:28` | `DONUT_CHART` → có lỗ |
| `chart-series.utils.ts` `isPieChartType`, `chartLegendSettings` | PIE/DONUT → mặc định hiện legend |
| `ControlWidgets.tsx:952` `NavigationButtonWidget` | `POPUP_BUTTON` → mở popup |
| `WidgetRenderer.tsx:142-143` | NAVIGATION/POPUP_BUTTON → chặn click khi đã có action |
| `IndustrialWidgets.tsx:45` | type thiết bị → trạng thái active, symbol mặc định |
| `binding-write.utils.ts` | `WRITABLE_CONTROL_TYPES`, `MOMENTARY_TYPES` |
| `binding.utils.ts` | `defaultBindingProperty`, `BINDABLE_PROPERTIES` |
| `inspector.utils.ts`, `WidgetPropertyPanel.tsx`, `WidgetDesignPanel.tsx`, `DesignerCanvas.tsx:1995`, `CanvasWidget.tsx`, `WidgetOperationPanel.tsx` | chọn field inspector, sửa text trực tiếp trên canvas |

Hệ quả cho `widget-catalog.types.ts` (P1-01): bindable và writable khác nhau theo variant. Ví dụ BUTTON `navigate` có `badge`, BUTTON `toggle` có `state`, IMAGE `stateful` có `value`. Đề xuất thêm `bindable?`, `writable?` và `defaultBindingProperty?` vào `WidgetVariantDef`. Khi variant có khai báo thì dùng của variant, nếu không thì dùng của entry.

## B. Bảng alias

| Type cũ | Type đích | Variant | Patch thêm | Key riêng giữ lại (renderer đọc) | Binding cũ → mới | Action / ghi chú |
|---|---|---|---|---|---|---|
| PUSH_BUTTON | BUTTON | `mode: 'momentary'` nếu `behavior==='momentary'`, còn lại `'action'` | — | text, label, variant, background, textColor, borderColor, icon, iconPosition, align, fontSize, pressValue, releaseValue, behavior, hover/pressed/disabledBackground, confirm, confirmMessage | text, disabled, value, visible → giữ nguyên | Ghi tag chỉ khi momentary (như hiện tại) |
| TOGGLE_BUTTON | BUTTON | `mode: 'toggle'` | — | textOn, textOff, value, state, background, activeBackground, textColor, activeTextColor, borderColor, label | value, state, disabled, visible → giữ nguyên (bindable của variant `toggle`) | Ghi `value` (writable) |
| NAVIGATION_BUTTON | BUTTON | `mode: 'navigate'` | — | text, targetScreenId, icon, iconSize, showIcon, iconGap, contentAlign, active, activeBackground, activeTextColor, activeGlow, badge, sampleBadge, hideZeroBadge, fontSize, fontWeight, background, textColor, borderColor | text, disabled, badge, visible → giữ nguyên (bindable của `navigate`) | Giữ cả `targetScreenId` lẫn action `navigateScreen`. Action có trước thì action thắng (logic `WidgetRenderer:143` chuyển sang kiểm tra `mode`) |
| POPUP_BUTTON | BUTTON | `mode: 'popup'` | — | như NAVIGATION_BUTTON; `targetScreenId` là id POPUP | text, disabled, visible | Giữ action `openPopup`. `onNavigate` → `onOpenPopup` theo `mode` |
| ROCKER_BUTTON | NUMERIC_INPUT | `variant: 'stepper'` | — | value, step, min, max, unit, disabled | value, disabled, visible → giữ nguyên | Ghi số, clamp min/max/step (`clampWriteValue`) |
| SLIDER | NUMERIC_INPUT | `variant: 'slider'` | — | value, min, max, step, label, color, textColor | value, disabled, visible | Ghi số |
| CHECKBOX | SWITCH | `variant: 'checkbox'` | — | label, value, state, checkedColor/activeColor, uncheckedColor/inactiveColor, checkColor/dotColor, labelColor, options | value, disabled, visible | Ghi boolean. Có `options` thì hiện nhóm (chỉ đọc) |
| CHECKBOX_GROUP | SWITCH | `variant: 'checkbox'` | — | options, value (mảng/chuỗi CSV), orientation, gap, boxSize/size, màu như trên | value, visible | Q4: type bị bỏ. Lint cảnh báo (xem A.7) |
| RADIO_GROUP | SELECT | `variant: 'radio'` | — | options, value, orientation, gap, boxSize/size, activeColor/checkedColor, inactiveColor/uncheckedColor, checkColor/dotColor, label, labelColor | value, disabled, visible | Ghi option value |
| RADIO (có `options`) | SELECT | `variant: 'radio'` | — | như RADIO_GROUP | value, disabled, visible | — |
| RADIO (không `options`) | SWITCH | `variant: 'checkbox'` | `checkShape: 'circle'` | label, value, state, activeColor, inactiveColor, checkColor, labelColor | value, disabled, visible | Xem A.8 |
| LED | INDICATOR | `variant: 'led'` (hoặc `'lamp'` nếu `layout==='stacked'`) | — | label, state, active, value, colorOn, colorOff, colorNoData, color, stateFrom, showStateText, stateLabels, sampleValue, strictData, layout, textColor | value, state, color, visible → giữ nguyên | Giống hệt INDICATOR |
| LINEAR_GAUGE | GAUGE | `variant: 'linear'` | — | label, min, max, value, unit, decimals, color, trackColor, textColor | value, color, visible | — |
| PROGRESS_BAR | GAUGE | `variant: 'bar'` | — | min, max, value, unit (thiếu thì hiện '%'), decimals, color, trackColor, textColor, showValue, barRadius, orientation | value, color, visible | Mục palette "Thanh tiến trình" trỏ tới GAUGE `bar` |
| GAUGE (thiếu variant) | GAUGE | `variant: 'radial'` | — | min, max, value, unit, decimals, color, trackColor, textColor | value, color, visible | Đổi hình có chủ đích (A.5) |
| DURATION_DISPLAY | NUMERIC_VALUE | `variant: 'duration'` | — | value (giây) | value → value | Renderer `duration` không dùng các default khác của NUMERIC_VALUE |
| QUALITY_DISPLAY | NUMERIC_VALUE | `variant: 'quality'` | — | label, value, target, tolerance, unit, decimals | value → value | — |
| IMAGE_CHANGER | IMAGE | `variant: 'stateful'` | — | src, alt, value, states[{value, src, alt}], objectFit, objectPosition | value → value (bindable của `stateful`: value, src, opacity, visible) | — |
| ALARM_INFO | ALARM_LIST | `variant: 'banner'` | — | title, severity, message, source, time | không có | Dữ liệu tĩnh như hiện tại. Nguồn alarm server thuộc P6 |
| AREA_CHART | REALTIME_TREND | `variant: 'area'` | — | areaMode, series, mọi key chart | value, series, visible (giữ). REALTIME_TREND có thêm value2 | `LineChartWidget` đọc `variant==='area'` thay cho type |
| PIE_CHART | CHART | `chartType: 'pie'` | — | series (staticValue), donutHoleSize, unit, legend* | value, series, visible | Legend mặc định bật theo `chartType` |
| DONUT_CHART | CHART | `chartType: 'donut'` | `donutHoleSize: 0.6` nếu thiếu | như PIE | như PIE | `PieChartWidget` đọc `chartType` |
| SCATTER_CHART | CHART | `chartType: 'scatter'` | — | series, mọi key chart | value, series, visible | — |
| OPC_UA_DASHBOARD | — | — | — | — | — | Q4: bỏ. Không có dòng DB nên không có dữ liệu đã lưu, chỉ có thể nằm trong package cũ. Render fallback, lint cảnh báo |

Alias chữ thường (`text`, `button`, `led`, `radio`…) vẫn giữ trong registry. Normalize chuyển type sang chữ hoa trước khi tra bảng.

## C. Thiết bị → ICON scada (P4-02)

Không tạo variant `classic`. `IndustrialWidget` chỉ được giữ làm renderer dự phòng tới P7-03.

Kế hoạch đề xuất một số id symbol không có trong `scada-symbols.constants.ts` (275 symbol). Bảng dưới là đề xuất thay thế:

| Type | Id trong kế hoạch | Có không | Đề xuất |
|---|---|---|---|
| MOTOR | `motor` | không | `pid-motor` |
| PUMP | `centrifugal-pump` | có | `centrifugal-pump`. Hiện `IndustrialWidget` dùng `pid-pumpcentri1`, có thể chọn cái này để giữ hình |
| VALVE | `gate-valve` | không | `horizontal-valve-hp` (hoặc `pid-valveax`) |
| FAN | `fan` | không | `pid-compfan` (hoặc `pid-pumpblower`) |
| CONVEYOR | `belt-conveyor` | không | **không có symbol băng tải.** Cần thêm symbol mới hoặc chấp nhận dùng tạm hình khác |
| SENSOR | `sensor` | không | chỉ có `leak-sensor`; gần nghĩa hơn là `meter` hoặc `small-meter` |
| HEATER | `heater` | không | **không có symbol lò nhiệt.** Gần nhất là `heat-exchanger-hp` hoặc `pid-exchheat` |
| CIRCUIT_BREAKER | `breaker` | không | `curcuit-breaker-hp` (id gốc viết sai "curcuit", giữ nguyên) |

Chuyển config:
- `state` / `running` / `value` → binding hoặc config `value` của ICON.
- `alarm` → rule lỗi trong `stateMap`.
- `runningColor`, `stoppedColor`, `alarmColor`, `noDataColor` → `stateMap` theo preset Chạy/Dừng/Lỗi (màu đặt vào `zoneColors` của zone chính).
- `symbols.{running,stopped,fault}` → rule `set.icon`.
- `color` (ghi đè màu) → `default.color`.
- Binding `state`, `running`, `value` → `value`. Binding `alarm` → `binding:alarm` làm nguồn rule lỗi. Binding `color` và `visible` giữ nguyên.

**Mất thông tin:** thiết bị cũ hiện `label` và badge trạng thái (Chạy/Dừng/Lỗi, `display`, `badgeStyle`), còn ICON scada không có hai thứ này. Đề xuất cho P4-01: ICON scada có thêm phần chú thích tuỳ chọn (`label`, `showStateText`), và text lấy từ `stateMap.set.text`. Như vậy chuyển 1:1 vẫn giữ được nhãn và trạng thái. Nếu không làm, nhãn sẽ biến mất trên các màn hình cũ.

## D. Phụ thuộc phát hiện thêm

- S2-05a/b (ghi tag control) trong `widget-sprints/checklist.json` vẫn `done: false`. Theo kế hoạch, P2-02..P2-05 phải đợi S2-05.
- `designer-server/src/hmi-core/builtins.ts` `LEGACY_NATIVE_TYPES` đã có đủ type cũ, kể cả OPC_UA_DASHBOARD và `UNKNOWN`.
- DB còn các dòng role (`ADMIN`, `OPERATOR`, `SUPERVISOR`, `VIEWER`) và `HMI_COMPONENT`, `HMI_CONTAINER` xuất hiện trong danh sách `INSERT` của migration. Cần kiểm tra ở P5-01: mấy giá trị này có phải dòng `widget_definitions` không, hay là bảng khác. Đó là "ADMINDRAFT" mà kế hoạch nhắc tới.
