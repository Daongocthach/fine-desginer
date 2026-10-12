# Biểu đồ: sửa được chú giải và làm inspector dễ dùng

Phạm vi: 6 loại chart (`CHART`, `REALTIME_TREND`, `AREA_CHART`, `PIE_CHART`, `DONUT_CHART`, `SCATTER_CHART`), gồm renderer (`widgets/components/*ChartWidget.tsx`), inspector (`ChartDesign` trong `inspector/WidgetDesignPanel.tsx`, `inspector/ChartSeriesListEditor.tsx`) và `widgets/utils/chart-series.utils.ts`.
Liên quan: plan `widget-design-consistency-plan.md` (D1-07 chuyển `ChartDesign` sang khung chuẩn, D2-06 token hoá chart). Plan này không đổi khung group, chỉ sửa nội dung bên trong.

---

## 0. Vì sao không đổi được chữ của chú giải (đã kiểm trong code, HEAD `c7e353c`)

| # | Lỗi | Vị trí | Người dùng thấy |
|---|---|---|---|
| R1 | Tên rỗng bị thay ngay bằng `Series N` khi normalize. Ô tên là input controlled, nên vừa xoá hết chữ là chữ cũ hiện lại. | `chart-series.utils.ts:38`, `ChartSeriesListEditor.tsx:98` | Bôi đen rồi Backspace thì không xoá được, phải gõ đè. |
| R2 | Line/Bar/Scatter chỉ vẽ chú giải khi có **≥ 2 series** (`seriesConfig.length > 1`). | `LineChartWidget.tsx:33`, `BarChartWidget.tsx:25`, `ScatterChartWidget.tsx:30` | Chart mới có 1 series: bật "Hiển thị chú giải" không có tác dụng, sửa tên cũng không thấy gì. |
| R3 | Chart mới không có `config.series`. Tên series 1 lấy từ `config.title` (đã deprecated, palette đặt "Production Trend", "Distribution"…) và không còn ô nào sửa `title`. | `chart-series.utils.ts:80`, `palette.constants.ts` (6 item chart) | Chú giải pie hiện "Distribution", người dùng đi tìm field "Distribution" mà không thấy. |
| R4 | Mỗi phím gõ tên gọi 2 action: `updateWidgetConfig({series})` và `updateWidget({bindings})`. Hai `historyGroup` khác nhau (`config:…:series` và `widget:…:bindings`) xen kẽ, nên nhóm undo bị cắt sau mỗi ký tự. | `WidgetDesignPanel.tsx` `handleSeriesChange`, `DesignerInspector.tsx:30` | Gõ "Nhiệt độ" thì phải Ctrl+Z khoảng 16 lần mới về lại. |
| R5 | Chuỗi cứng tiếng Anh: `Series N`, `Series 2`, `Y-Tag`, `X-Tag`. | `chart-series.utils.ts:38,80,90`, `ChartSeriesListEditor.tsx:166,182` | Lẫn tiếng Anh trong giao diện tiếng Việt. |

### Giao diện khó dùng

- Hàng series: ô tên `h-7` bị ép giữa 6 nút (mở rộng, chấm màu, ẩn/hiện, lên, xuống, xoá). Inspector rộng khoảng 280px nên ô tên chỉ còn khoảng 90px, tên dài bị che.
- Chấm màu chỉ để xem. Muốn đổi màu phải bấm chevron rồi tìm ô Màu.
- Không có chỗ chỉnh chú giải: `legendPosition` có trong `chart.types.ts` nhưng không renderer nào đọc. Cỡ chữ cứng `text-[11px]`, cắt ở `max-w-[100px]`/`[120px]`.
- 4 renderer tự viết 4 bản chú giải khác nhau (căn phải, căn trái, có hoặc không có giá trị).
- Trong designer, click vào chú giải sẽ **ẩn series** (hành vi của runtime). Người dùng tưởng là chọn để sửa, nhưng thực tế lại làm mất đường trên chart.
- Không sửa được tên trực tiếp trên canvas, khác với TEXT và ô bảng.

---

## 1. Quyết định

- **L1. Lưu tên đúng như người dùng gõ** (kể cả rỗng). `normalizeChartSeries` giữ nguyên `name`. Tên mặc định chỉ dùng khi hiển thị, qua helper `seriesLabel(series, index, t)`. Trong inspector, tên mặc định hiện làm placeholder.
- **L2. Chú giải luôn tuân theo công tắc.** Hiệu lực = `config.showLegend ?? (series.length > 1)`. Màn hình cũ không đổi hình ảnh, còn người dùng bật công tắc thì thấy chú giải ngay cả khi chỉ có 1 series. Công tắc trong inspector hiển thị đúng giá trị hiệu lực này.
- **L3. Gõ tên = 1 bước undo.** Đổi tên, màu, độ dày hay ẩn/hiện chỉ patch `config.series`. Chỉ gọi `syncSeriesBindings` khi `tagId`/`xTagId`/`yTagId` hoặc danh sách id thay đổi. Gõ liên tục cập nhật canvas trực tiếp, cùng một `historyGroup` `config:<id>:series:<seriesId>:name`.
- **L4. Một component chú giải dùng chung** `widgets/components/chart/ChartLegend.tsx` cho cả 4 renderer, đọc `legendPosition`, `legendAlign`, `legendFontSize`, `legendColor`, `legendShowValue`. Mặc định giữ đúng hình ảnh hiện tại: trên/phải cho line, bar, scatter; phải cho pie.
- **L5. Trong designer, click chú giải = chọn series để sửa** (cuộn tới và highlight hàng trong inspector). Double-click = sửa tên ngay tại chỗ. Ẩn/hiện series khi click chỉ có ở Preview/Runtime.
- **L6. Không migrate DB.** Chart cũ không có `series` vẫn đọc như hiện tại. Lần sửa đầu tiên sẽ ghi `series` vào config, như đang làm.

## 2. Giao diện đích

```
▾ Chuỗi dữ liệu                         (Pie/Donut: "Lát")
  ┌──────────────────────────────────────────┐
  │ ⋮⋮ ● [Nhiệt độ lò 1________________] ⋯ │  ⋮⋮ kéo để sắp xếp · ● mở chọn màu
  │       {Lo1.Temp}                     ▸ │  token tag · ▸ mở chi tiết (độ dày, kiểu nét…)
  ├──────────────────────────────────────────┤
  │ ⋮⋮ ● [Series 2 (placeholder)_______] ⋯ │  ⋯ = Ẩn/Hiện · Nhân bản · Lên · Xuống · Xoá
  │       { + }                          ▸ │
  └──────────────────────────────────────────┘
  [+ Thêm chuỗi]

▾ Chú giải
  Hiển thị                         [●  ]
  Vị trí      [ ↑ ][ ↓ ][ ← ][ → ]
  Căn         [Đầu][Giữa][Cuối]
  Cỡ chữ  [11 ▾]     Màu  [● #475569  ↺]
  Hiện giá trị hiện tại            [  ●]
```

Trên canvas: rê chuột lên một mục chú giải thì mục đó có viền nét đứt. Double-click mở ô nhập đè lên mục, Enter để lưu, Esc để huỷ, Tab để sang series kế tiếp.

---

## 3. Đợt C0: Sửa lỗi (khoảng 1 ngày, làm trước, phát hành được ngay)

### C0-01 Xoá được tên series · S
- `chart-series.utils.ts`: giữ `name: s.name ?? ''`. Thêm `seriesLabel(s, idx, t)`, hàm này trả `s.name.trim()` nếu có, nếu không thì trả `t('widgets.chart.seriesN', { n: idx + 1 })`. Nhánh legacy `config.title` vẫn giữ để chart cũ không đổi chữ.
- 4 renderer (chú giải, tooltip, `<title>`) dùng `seriesLabel`.
- `ChartSeriesListEditor`: `placeholder = seriesLabel(item, idx, t)`.

**Nghiệm thu:** test `chart-series.utils.test.ts`: `name: ''` thì normalize giữ `''` và `seriesLabel` trả "Chuỗi 1". Test editor: xoá hết chữ thì ô trống và placeholder hiện "Chuỗi 1". Gõ "A" thì `series[0].name === 'A'`.

### C0-02 Công tắc chú giải có tác dụng với 1 series · S
- Thêm `isLegendVisible(config, seriesCount)` vào `chart-series.utils.ts` theo L2. Thay 3 chỗ `config.showLegend !== false && seriesConfig.length > 1`, cùng chỗ pie `config.showLegend !== false` (pie giữ mặc định `true`).
- Inspector: `ToggleControl` dùng giá trị hiệu lực.

**Nghiệm thu:** `chart-widgets.test.tsx`: line 1 series không có `showLegend` thì không có chú giải. Với `showLegend: true` thì có chú giải chứa tên series. Snapshot cũ không đổi.

### C0-03 Một bước undo cho mỗi lần đổi tên · S
- `handleSeriesChange(next, prev)`: chỉ gọi `onChange({ bindings })` khi tập `{id, tagId, xTagId, yTagId}` khác nhau.
- Đổi tên gọi `onConfigChange` với `historyGroup` riêng cho từng series và từng field. Thêm tham số `options` cho `onConfigChange` ở `TypeDesignProps` nếu chưa có.

**Nghiệm thu:** `designer.store.test.ts` hoặc test inspector: gõ 5 ký tự vào tên rồi `undo()` một lần thì tên trở về giá trị ban đầu, `bindings` không đổi tham chiếu.

### C0-04 i18n chuỗi cứng · S
- Thêm key ở `vi/en/zh`:
  - `widgets.chart.seriesN` ("Chuỗi {{n}}" / "Series {{n}}" / "系列 {{n}}");
  - `widgets.chart.sliceN`;
  - `designer.inspector.fields.xTag` và `designer.inspector.fields.yTag`.
- Thay `Series N`, `Series 2`, `Y-Tag`, `X-Tag`. Bỏ fallback tiếng Việt trong `t('common.show', 'Hiện')`… của các file chart.

**Nghiệm thu:** grep `'Series \|Y-Tag\|X-Tag'` trong `widgets/` và `designer/components/inspector/` không còn kết quả.

---

## 4. Đợt C1: Inspector dễ dùng (khoảng 2–3 ngày)

### C1-01 `ChartLegend` dùng chung · M
- Tạo mới `widgets/components/chart/ChartLegend.tsx`.
- Props: `{ items: {id,label,color,value?,hidden}[], position, align, fontSize, color, showValue, interactive: 'toggle'|'select'|'none', onItemClick, onItemDoubleClick, highlightedId }`.
- Bố cục: `top`/`bottom` xếp ngang và tự xuống dòng, `left`/`right` xếp dọc và có cuộn. Tên dài tối đa 40% chiều rộng chart, kèm `title` để xem đủ.
- Thêm vào `ChartGeneralConfig`: `legendAlign?: 'start'|'center'|'end'`, `legendFontSize?: number`, `legendColor?: string`, `legendShowValue?: boolean` (line hiện đang hiện giá trị, nên mặc định `true` cho line và `false` cho các loại khác).
- 4 renderer bỏ phần chú giải tự viết, dùng `ChartLegend`. Màu chữ mặc định dùng token `text-hmi-text-muted` (khớp D2-06).

**Nghiệm thu:**
- Test `ChartLegend.test.tsx` cho 4 vị trí và 3 cách căn, `fontSize`, tên dài có `title`.
- Ảnh chụp 6 chart với config mặc định không đổi so với trước C1 (so tay hoặc Playwright nếu D1-11 đã có).

### C1-02 Section "Chú giải" trong inspector · S
Trong `ChartDesign`, tách các field chú giải khỏi section "Hiển thị" thành section `legend` (mở sẵn khi chú giải đang hiện), gồm:
- `ToggleControl` Hiển thị;
- `SegmentedControl` Vị trí (icon mũi tên);
- `SegmentedControl` Căn;
- `FontSizeControl`;
- `ColorControl` (có reset);
- `ToggleControl` Hiện giá trị.

Ẩn các field con khi công tắc tắt. Mọi chuỗi qua `t()`.

**Nghiệm thu:** test inspector: đổi vị trí sang "Dưới" thì `onConfigChange({legendPosition:'bottom'})`. Khi tắt chú giải thì không còn combobox con.

### C1-03 Hàng series gọn, ô tên rộng · M
Viết lại phần đầu mỗi hàng trong `ChartSeriesListEditor`:
- Tay kéo `⋮⋮`: kéo thả bằng HTML5 drag (dự án chưa có `@dnd-kit` nên không thêm dependency), kèm phím Alt+↑/↓.
- Chấm màu là nút mở `ColorControl` dạng popover.
- Ô tên `TextControl` cao `h-8.5` (U2), chiếm hết phần còn lại.
- Menu `⋯` (`DropdownMenu`) gồm: Ẩn/Hiện, Nhân bản, Lên, Xuống, Xoá.
- Dòng 2 là token tag cùng nút `▸` mở chi tiết.
- Series bị ẩn hiển thị mờ, có icon mắt gạch.
- Enter trong ô tên của series cuối sẽ tạo series mới và focus vào đó (thêm nhanh nhiều series).
- Pie/Donut đổi tiêu đề thành "Lát" và nút thành "Thêm lát".

**Nghiệm thu:**
- Test: mỗi hàng chỉ còn 3 nút (kéo, màu, ⋯) cùng ô tên. Ô tên có accessible name "Tên chuỗi 1".
- Menu "Nhân bản" tạo series có id mới, cùng màu và tên kèm " (2)".
- Alt+↓ đổi thứ tự.

### C1-04 Mặc định palette có sẵn series · S
- `palette.constants.ts`: bỏ `title` khỏi `defaultConfig` của 6 chart, thay bằng `series`. Line/Bar/Area/Scatter có 1 series tên rỗng (hiện "Chuỗi 1"). Pie/Donut có 3 lát rỗng tên, kèm `staticValue` 50/30/20.
- Chỉ áp cho widget mới tạo, chart cũ không đổi.

**Nghiệm thu:** `palette.constants.test.ts` đã cập nhật. Thả Pie mới thì chú giải có 3 mục "Lát 1..3", và inspector có 3 hàng.

---

## 5. Đợt C2: Sửa trực tiếp trên canvas (khoảng 2 ngày)

### C2-01 Click chú giải trong designer để chọn series · S
- Renderer nhận `interactive` theo ngữ cảnh: designer → `'select'`, preview/runtime → `'toggle'`. Lấy từ context sẵn có (`useWidgetSampleMode`/`runtime`) hoặc thêm `WidgetDesignContext`.
- Designer store thêm `focusedChartSeries: { widgetId, seriesId } | null` (không lưu vào document).
- `ChartSeriesListEditor` cuộn tới hàng tương ứng, highlight 1.5s rồi focus ô tên.

**Nghiệm thu:** test DesignerCanvas: click mục chú giải thì widget được chọn, store có `focusedChartSeries`, `series.visible` không đổi. Ở Runtime, click vẫn ẩn/hiện như cũ.

### C2-02 Double-click để sửa tên tại chỗ · M
- Theo mẫu `editingWidgetId` cùng `TableCellInlineEditor`: thêm `editingLegend: { widgetId, seriesId }`. `ChartLegend` render `<input>` đè đúng vị trí và cỡ chữ của mục.
- Enter/blur để lưu (1 bước undo), Esc để huỷ, Tab/Shift+Tab sang mục kế hoặc trước. Trong lúc sửa, phím tắt canvas (Delete, mũi tên, Ctrl+C) không chạy.
- Thêm mục "Đổi tên chú giải" vào `CanvasContextMenu` khi chuột phải lên một mục.

**Nghiệm thu:**
- Test: double-click mục 2, gõ "Áp suất", Enter thì `series[1].name === 'Áp suất'`. Esc thì không đổi. Đang sửa mà bấm Delete thì widget không bị xoá.
- Undo một lần thì về tên cũ.

### C2-03 Tích hợp · S
- Chạy `npm run validate && npm test && npm run build`.
- Kịch bản tay: tạo Line 3 series, đổi tên cả trên inspector lẫn trên canvas, đổi vị trí chú giải, tạo Pie 3 lát, rồi Preview để kiểm tra click ẩn/hiện.
- Ghi `report-chart-legend.md`.

---

## 6. Thứ tự và phụ thuộc

```
C0-01 → C0-02 → C0-03 → C0-04        (phát hành riêng được)
C0-* → C1-01 → C1-02
C0-* → C1-03 → C1-04
C1-01 → C2-01 → C2-02 → C2-03
```

- Nếu D1-07 (khung chuẩn cho ChartDesign) chưa xong, làm C1-02/C1-03 ngay trong `ChartDesign` hiện tại. D1-07 chỉ việc chuyển nguyên section sang.
- C1-01 dùng class `hmi-*` sẵn có, không dùng `slate-*`/`dark:`, để qua được hàng rào D2-08.

## 7. Quy tắc

Giống plan widget-design-consistency §2:
- Không đụng git.
- Chuỗi mới qua `t()` và có ở cả 3 locale.
- `npx prettier --write` chỉ trên file đã sửa.
- Mỗi task chạy vitest liên quan cùng `npm run validate`.

## 8. Cần chốt

1. **L2:** chart 1 series mặc định *không* hiện chú giải (giữ hình ảnh cũ), bật công tắc mới hiện. Khuyến nghị: đồng ý.
2. **L5:** trong designer, click chú giải chọn series thay vì ẩn series. Khuyến nghị: đồng ý.
3. **C1-04:** Pie mới có sẵn 3 lát mẫu, hay chỉ 1.
