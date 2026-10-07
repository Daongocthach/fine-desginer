# Design — Bộ template HMI “Hệ thống bơm & bồn nước”

> Bản thiết kế lần 1 (chưa có `design-review.json`). Dựa trên `requirements.md` cùng thư mục; nếu mâu thuẫn, tin nhắn gốc của người dùng thắng.
> **Không có ảnh tham chiếu**: người dùng nhắc “ảnh đính kèm” nhưng không có ảnh. Bố cục, màu và kích thước dưới đây suy ra từ mô tả chữ; độ giống ảnh không kiểm chứng được và báo cáo bàn giao phải nói rõ điều này.

## 1. Tổng quan

Bộ template được giao như **layout template dựng sẵn của designer** — cơ chế đã có: `LAYOUT_TEMPLATES` + `buildLayoutTemplate()` (`designer-web/src/features/designer/constants/layout-templates.constants.ts`, `designer-web/src/features/designer/utils/layout-templates.utils.ts`), chèn qua tab Templates (`components/sidebar/ProjectTemplatesTab.tsx`) hoặc kéo thả (`symbolId = 'template:<key>'`, `DesignerWorkspace.insertTemplate` → `instantiateSymbol`). Mỗi template sinh ra một cây **widget native thường** (PANEL, GROUP, TEXT, ICON, NUMERIC_VALUE, INDICATOR, NAVIGATION_BUTTON, TANK, PUMP, PIPE, DATETIME, REALTIME_TREND, ALARM_LIST), text dịch bằng `t()` lúc chèn, không có binding/action. Sau khi chèn, người dùng chỉnh kích thước/màu/tiêu đề/binding bằng inspector hiện có; designer lưu qua `PUT /screens/:id/design` như mọi widget khác. Màn hình mẫu là một layout template full-screen (`pumpTankOverview`) ghép chính các builder của 12 template.

Không tạo widget type mới, không bảng DB mới, không migration. Phần còn thiếu của widget có sẵn (hiển thị “—”, phân biệt mất kết nối, bồn trụ đứng, trend hai series…) được giải bằng **nâng cấp tối thiểu, opt-in** trên renderer/inspector của các type đã có trong catalog (`widget_definitions`) và registry (`widget-registry.ts`). Màn hình cũ không đổi hành vi vì mọi hành vi mới chỉ bật khi config có `strictData: true` hoặc key mới.

Stack khóa sau khi duyệt: React 19 + TypeScript 5.9 strict + Tailwind 4 + shadcn/ui + lucide-react (`lucide-react/dynamic` đã dùng ở `IconWidget`) + i18next; SVG inline JSX cho đồ họa bồn/trend; Vitest + Testing Library. Không thêm dependency. Backend NestJS/Prisma và `database/` **không đổi schema/API**; chỉ thêm một spec test ở server (§9).

## 2. Cơ chế hiện có đã kiểm tra và quyết định

### 2.1 Chọn cơ chế template (Q1)

| Ứng viên | Hiện trạng (đã đọc) | Quyết định |
|---|---|---|
| (a) Layout template FE `template:<key>` | `layout-templates.utils.ts`: `TemplateNode` → `normalizeWidget` → `applyAutoLayout` → `SymbolDefinition`; gallery có preview `LayoutTemplatePreview`; test `auto-layout.utils.test.ts` kiểm tra mọi template “binding-free, nằm trong khung”. | **Chọn.** Dùng chung cho mọi project, i18n lúc chèn, không cần ghi DB, test sẵn có. |
| (b) Project symbols (`project_symbols`, migration 020, `SaveSymbolDialog`, `useProjectSymbols`) | Lưu theo project, cần ghi DB. | Không dùng để giao template. Người dùng vẫn có thể lưu bản đã tùy biến thành symbol của dự án bằng chức năng sẵn có. |
| (c) Component library server (`component_definitions`/`component_versions`, migration 021, `hmi-core/template.ts`, `/components`) | FE không gọi endpoint nào (grep `designer-web/src` = 0); FE lưu bằng widget rows. | Không dùng: phải dựng cả lớp FE còn thiếu → thành hệ thống song song trên thực tế. |
| Widget `HTML` (iframe sandbox, `LinkedCodeWidget`) | Chỉ đẩy giá trị vào `[data-value]`, không có quality, nặng khi nhiều instance. | Không dùng cho template. |

### 2.2 Ràng buộc lưu trữ đã xác minh

- `ScreensService.saveDesign` (`designer-server/src/modules/screens/screens.service.ts`, khoảng dòng 221–236) từ chối widget có `type` không có trong `widget_definitions` đang active → widget type mới sẽ cần migration catalog. Thiết kế này chỉ dùng type đã có (migration 003/012/016/018/026), nên **không cần DB/catalog change**.
- `config` là JSON tự do; DTO binding (`save-screen-design.dto.ts`) chỉ yêu cầu `property` 1–100 ký tự → các property bind mới (`value2`, `valueBackground`, `status`, `rows`, `badge`, `headerExtra`) lưu được.
- Danh sách property bind trong designer lấy từ `BINDABLE_PROPERTIES` (`designer/utils/binding.utils.ts`), vì API màn hình chỉ select `definition { type, name, category, icon }` (không có `propertySchema`). `property_schema.bindable` trong catalog DB chỉ được designer-agent đọc → để nguyên, ghi backlog (§11).
- Runtime chỉ cho đọc tag được widget tham chiếu: `widgetTagReferences` (`modules/runtime/widget-access.ts`) → `convertLegacyScreen` → `collectReferences` (`hmi-core/document.ts`) lấy **mọi** binding có `tagId`; `convertBinding` chấp nhận property khớp `^[a-zA-Z_][a-zA-Z0-9_]{0,59}$`; manifest legacy có `additionalProps: true`. Các property mới khớp regex → tag vẫn được runtime phép đọc. Thêm spec khẳng định điều này (§9).
- Localization dự án: key dịch là `text, label, title, placeholder, description, tooltip, unit` (khớp giữa `common/localization/widget-localization.ts` và `features/projects/utils/project-localization.utils.ts`), duyệt cả object/array lồng. Mọi chuỗi hiển thị mới trong config dùng key `label`/`title`/`unit` (lồng trong object riêng) để dịch được qua localization dự án.

### 2.3 Đường render designer / preview / runtime

- Một registry `widgetRegistry` → `WidgetRenderer` (memo `sameRender`) dùng cho canvas designer (`runtime` không set), preview (`PreviewPage` → `RuntimeWidgetCanvas` với `runtime`) và runtime (`RuntimeShell.RuntimeView` → `RuntimeWidgetCanvas`); build runtime riêng `src/runtime/` dùng lại cùng widget code.
- `WidgetRenderer`: `effectiveConfig = {...config, ...boundValues}`; renderer nhận thêm `tagSnapshot` (đọc được `quality`, `timestamp`) và `onNavigate`.
- Điều hướng: `onNavigate(screenId)` → `PreviewPage.navigateToScreen` / `RuntimeView.navigateToScreen` (`paths.runtime(projectId, screenId)`); action `NAVIGATE_SCREEN` ở `widget-actions.utils.ts`; `NavigationButtonWidget` đọc `config.targetScreenId`.
- Dữ liệu mẫu hiện có: `SampleDataBadge` / `ChartNoData` (`SampleData.tsx`); `AlarmListWidget` và `LineChartWidget` chỉ hiện mẫu khi `runtime` falsy. **Preview hiện hành xử như runtime** (truyền `runtime`), nên hôm nay không có demo ở preview.
- Quality: chuỗi OPC UA (`Good`, `GOOD`, `BadCommunicationError`, `Uncertain…`); quy ước hiện có ở `LiveDataStatusBadge` là `quality.toUpperCase().startsWith('GOOD')`.

### 2.4 Giới hạn widget hiện có cần xử lý

| Widget | Giới hạn (đã đọc source) | Cách xử lý |
|---|---|---|
| `NUMERIC_VALUE` (`DashboardWidgets.tsx`) | `value ?? config.value ?? 0`; chỉ một bố cục ngang; icon chỉ 10 key. | Thêm `strictData`, `layout`, `format`, `valueMap`, `status`, icon Lucide động (§4.2). |
| `TANK` (`IndustrialWidgets.tsx`) | fallback 60; một hình; không mã cảm biến, không thang đo. | Thêm `shape`, `code`, `showScale`, `strictData` (§4.3). |
| `INDICATOR` (`IndicatorWidget.tsx`) | Hai trạng thái; không có dữ liệu = màu “off” giống offline. | `strictData` ba trạng thái + `stateFrom: 'quality'` (§4.4). |
| `PUMP` (`IndustrialWidget`) | Icon Lucide, mặc định palette `state: 'running'`. | `display: 'symbol' | 'badge'`, nhãn RUNNING/STOPPED/FAULT, ký hiệu SCADA theo trạng thái (§4.5). |
| `NAVIGATION_BUTTON` (`ControlWidgets.tsx`) | Không icon, không trạng thái active, không badge, không có inspector chọn màn hình đích. | `icon`, `active`, `badge`, chọn `targetScreenId` trong inspector (§4.6). |
| `PANEL` (`PanelWidget`) | Tiêu đề + mô tả; không icon/nút/nội dung phụ. | `titleIcon`, `headerExtra`, `viewAll` (§4.1). |
| `REALTIME_TREND` (`LineChartWidget.tsx`) | Một series, lịch sử chỉ `useState` trong phiên, không trục thời gian/tooltip/legend. | Hai đường, legend, trục thời gian, tooltip; lịch sử lưu trữ vẫn thiếu API (§4.7). |
| `ALARM_LIST` (`DataWidgets.tsx`) | Chỉ `config.rows` tĩnh; runtime không nguồn → `noSource`; cột cố định. | Nguồn `rows` qua binding tag, máy trạng thái 4 trạng thái, cột cấu hình được, `listKind: 'events'` (§4.8). |
| `TEXT` (`TextWidget.tsx`) | Không có nguồn tên người dùng. | `textSource: 'viewer'` (§4.9). |
| `IMAGE_CHANGER` | Không inspector, ẩn khỏi palette (`EXTENDED_PALETTE_ITEMS`). | Không dùng làm mặc định; dùng ký hiệu SCADA đóng gói (§4.5). |

## 3. Nền tảng dùng chung

### 3.1 Chế độ dữ liệu nghiêm ngặt `strictData`

`config.strictData === true` (boolean, mặc định không có ⇒ hành vi cũ) là công tắc opt-in. Mọi template đặt nó cho mọi widget hiển thị dữ liệu. Inspector có toggle ở tab Dữ liệu (§6.3). Khi bật:

1. **WidgetRenderer** gọi `resolveWidgetBindingValues(widget, values, { requireUsableQuality: true })`: reading có quality “bad” bị bỏ như thể chưa có (giá trị cũ không được ghi đè config). Đây là điểm duy nhất lọc quality, áp cho mọi property bind (giá trị, màu, nhãn).
2. Renderer **không dùng giá trị tĩnh của config làm dữ liệu** (`config.value`, `config.state`, `config.rows`…); không có reading tốt ⇒ “—” hoặc trạng thái tương ứng.
3. Renderer xác định trạng thái dữ liệu của property chính bằng helper chung (3.2) để hiển thị phân biệt.

Lý do chọn opt-in thay vì sửa mặc định: `NUMERIC_VALUE`/`TANK` hiện có trên màn hình người dùng (ví dụ widget từ `createWidgetFromTag` có `value: 0`); đổi mặc định sẽ đổi màn hình đang chạy (NFR-5). Ghi chú bàn giao nêu rõ hành vi cũ vẫn giữ khi tắt.

### 3.2 Helper trạng thái dữ liệu — file mới `designer-web/src/features/widgets/utils/data-state.utils.ts`

```ts
export type TagQualityClass = 'good' | 'uncertain' | 'bad'
/** unbound: không có binding READ/TWO_WAY có tagId; pending: có binding, snapshot chưa có tag; */
export type WidgetDataState = 'unbound' | 'pending' | 'bad' | 'uncertain' | 'good'
export function classifyQuality(quality: unknown): TagQualityClass
// GOOD* → good; UNCERTAIN* → uncertain; còn lại (kể cả rỗng/không phải string) → bad
export function bindingDataState(widget: DesignerWidget, property: string, snapshot?: TagValueSnapshot): WidgetDataState
export function firstBoundProperty(widget: DesignerWidget, candidates: readonly string[]): string | undefined
export function isStrictData(config: WidgetConfig): boolean // config.strictData === true
export function formatLocaleNumber(value: number, decimals: number, locale?: string): string
// Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d }); d kẹp 0..6
export function formatDurationSeconds(seconds: number, t: TFunction): string // cùng định dạng DurationDisplayWidget
```

`binding-values.utils.ts`: `resolveWidgetBindingValues(widget, snapshot, options?: { requireUsableQuality?: boolean })` — khi option bật, bỏ qua reading có `classifyQuality(...) === 'bad'`. Chữ ký cũ giữ nguyên (tham số thứ ba tùy chọn) nên các nơi gọi khác (`resolveWidgetBindingValue`, simulator) không đổi. `sameBoundTagValues` đã so sánh `quality` nên đổi quality vẫn re-render.

Bảng hiển thị chuẩn (áp cho mọi widget strict trừ khi mục riêng nói khác):

| Trạng thái | Giá trị hiển thị | Dấu hiệu | Ghi chú |
|---|---|---|---|
| `unbound` | “—” (hoặc giá trị mẫu, xem 3.3) | màu trung tính | Bảng/biểu đồ: thông báo “Chưa cấu hình nguồn”. |
| `pending` | “—” | `title` = `widgets.dataState.pending` (“Đang chờ dữ liệu”) | Không dùng 0, không dùng config. |
| `bad` | “—” | màu `badColor` (mặc định `#94a3b8`), icon `WifiOff` 12px, `title`/sr-only `widgets.dataState.bad` (“Mất kết nối”) | Giá trị cũ không hiện. |
| `uncertain` | giá trị đã định dạng | viền/chấm vàng `warningColor`, `title` `widgets.dataState.uncertain` | Coi là “cảnh báo chất lượng”. |
| `good` | giá trị đã định dạng | — | |

### 3.3 Dữ liệu demo tách khỏi runtime

- **Nguồn demo**: (1) dữ liệu mẫu dựng sẵn trong renderer (đã có cho `ALARM_LIST`, `REALTIME_TREND`; thêm mẫu sự kiện cho `listKind: 'events'`); (2) key `config.sampleValue` (number | string) chỉ cho `NUMERIC_VALUE`, `TANK`, `PUMP` — builder màn hình mẫu đặt giá trị minh họa. `INDICATOR` (kết nối) **không** có giá trị mẫu, để không bao giờ hiện “Online” giả.
- **Khi nào được hiện**: hook mới `useWidgetSampleMode(runtime)` (file `features/widgets/hooks/useWidgetSampleMode.ts`, export context `WidgetSampleModeContext = createContext(false)`): trả `!runtime || useContext(WidgetSampleModeContext)`. Chỉ hiện mẫu khi hook trả `true` **và** trạng thái là `unbound` hoặc `pending`.
- **Designer**: canvas render với `runtime` falsy ⇒ có mẫu (như hiện nay).
- **Preview**: mặc định giống runtime (không mẫu). Header preview thêm nút bật/tắt “Dữ liệu mẫu” (`Button variant="outline"`, `aria-pressed`, query `?demo=1`); khi bật, `PreviewPage` bọc canvas bằng `WidgetSampleModeContext.Provider value`, và hiện băng thông báo `role="status"` “Đang hiển thị dữ liệu mẫu — không phải dữ liệu thực”. Giá trị thật (reading tốt) luôn thắng mẫu.
- **Runtime**: `RuntimeShell` và `src/runtime/` không bao giờ render provider ⇒ hook trả `false` ⇒ không mẫu. `config.sampleValue` vẫn nằm trong snapshot release nhưng bị bỏ qua (không render). Bất biến này do lớp widget FE sở hữu (một hook duy nhất), có test runtime (§9).
- **Dấu hiệu mẫu**: layout dạng thẻ (`metric`, `card`, bảng, trend, `TANK`) dùng `SampleDataBadge`; layout nhỏ (`row`, `inline`, `readout`, badge bơm) dùng component mới `SampleValueMarker` trong `SampleData.tsx`: chấm vàng 6px `aria-label={t('widgets.sampleData')}` + giá trị in nghiêng. Mọi phần tử mẫu mang `data-sample="true"` để test.

### 3.4 Tên người vận hành — context `WidgetViewerContext`

File mới `features/widgets/hooks/useWidgetViewer.ts`: `WidgetViewerContext = createContext<{ name: string | null } | null>(null)`, `useWidgetViewer()`.

- `RuntimeShell`: chế độ `DESIGNER` → `useAuthStore(selectCurrentUser)` → `displayName || username`; chế độ `PROJECT`/`PUBLIC` có phiên → `user.displayName ?? user.username`; `PUBLIC` chưa đăng nhập → `null`. Provider bọc `RuntimeView`.
- `PreviewPage`: người dùng designer hiện tại.
- Designer canvas: không provider.
- Hiển thị (TEXT `textSource: 'viewer'`, §4.9): có tên → tên; provider có nhưng `null` → “—”; không provider và `runtime` falsy → placeholder in nghiêng `widgets.viewer.placeholder` (“Người vận hành”) kèm `SampleValueMarker`.

## 4. Nâng cấp widget (đều opt-in, cùng type cũ)

Quy ước chung: mọi key mới là tùy chọn; giá trị sai kiểu bị bỏ qua và dùng mặc định; text hiển thị mặc định của app đi qua `t()`; text do template đặt vào config là dữ liệu dự án.

### 4.1 PANEL — SectionPanel

Renderer `PanelWidget` (đã nhận `onNavigate`):

| Key | Kiểu / giới hạn | Mặc định | Ý nghĩa |
|---|---|---|---|
| `title` (có) | string ≤ 200 | — | Tiêu đề. |
| `titleIcon` | tên Lucide (`iconNames`) | không | Icon trước tiêu đề; tên không hợp lệ ⇒ không vẽ icon. |
| `titleColor` (có), `titleFontSize` | màu / số 10–32 | theme / 14 | |
| `headerExtra` | string ≤ 120, **bindable** | không | Nội dung phụ bên phải (ngày, số lượng). |
| `viewAll` | `{ label: string }` | không | Có `label` ⇒ hiện nút “Xem tất cả”. |
| `viewAllScreenId` | string (id màn hình) | không | Đích điều hướng. |
| `background`, `borderColor`, `borderWidth`, `radius`, `shadowSize` (có) | | | Do frame `WidgetRenderer` vẽ. |
| `autoLayout.padding` (có) | | | “Padding” của nội dung — chỉnh ở mục Auto layout hiện có. |

Nút “Xem tất cả” là `<Button size="sm" variant="ghost">` (shadcn) với `aria-label` = label. Runtime/preview: chỉ render khi có `viewAllScreenId` và `onNavigate`; click/Enter gọi `onNavigate(viewAllScreenId)` và `stopPropagation`. Designer: luôn render (để thấy bố cục), không tương tác; thiếu đích ⇒ viền nét đứt + `title` `widgets.panel.viewAllUnset`. `headerExtra` khi `strictData` và binding không có reading tốt ⇒ giữ text tĩnh (template đặt “—”).

### 4.2 NUMERIC_VALUE — MetricCard, SensorReadout, dòng của SystemStatus/DailySummary, số cảnh báo header

| Key | Kiểu / giới hạn | Mặc định | Ý nghĩa |
|---|---|---|---|
| `layout` | `'card' \| 'metric' \| 'row' \| 'readout' \| 'inline'` | `'card'` | `card` = bố cục cũ. `metric`: icon trên, tên, giá trị lớn, đơn vị dưới. `row`: nhãn trái, giá trị (+đơn vị) phải, có nền giá trị. `readout`: `code` phía trên, ô navy chứa giá trị + đơn vị. `inline`: chỉ giá trị (+đơn vị), cho header/nhãn nhỏ. |
| `label`, `unit` (có) | string | | |
| `code` | string ≤ 40 | không | Mã cảm biến (ví dụ `FT-101`), mã kỹ thuật không dịch. |
| `icon` | key cũ hoặc tên Lucide | `chart` | Thêm `DynamicIcon` khi không có trong map cũ; `''` ⇒ không icon. |
| `decimals` | số nguyên 0–6 | 0 | Strict: `formatLocaleNumber` (min=max=decimals). |
| `format` | `'number' \| 'duration' \| 'text'` | `'number'` | `duration`: giá trị là giây → `formatDurationSeconds`. `text`: `String(value)`. |
| `valueMap` | mảng ≤ 20 `{ value: string\|number\|boolean, label?: string, color?: string, background?: string }` | không | Khớp đầu tiên theo `matchesRule(value, {op:'==', value})` (tái dùng `binding-values.utils.ts`) ⇒ hiện `label`, màu chữ/nền. Không khớp ⇒ giá trị thô, nền trung tính. Phần tử sai kiểu bị bỏ. |
| `color` (có, bindable), `textColor`, `labelColor`, `iconColor`, `iconBackground` (có) | màu | | |
| `valueBackground` | màu, **bindable** | trong suốt (`row`), `#0b2545` (`readout`) | |
| `unitColor` | màu | `#64748b` (`readout`: `#a9b8d0`) | Đơn vị nhỏ hơn giá trị (0.55× cỡ chữ giá trị). |
| `status` | **bindable** (không lưu tĩnh) | — | Sau transform: `ALARM_STATES` hoặc `'alarm'` ⇒ alarm; `'warning'`/`'warn'` hoặc `isActiveState` ⇒ warning; còn lại normal. Dùng cho “cảnh báo” của SensorReadout và màu trạng thái MetricCard; ngưỡng được nhập bằng rules của binding (BindingTransformEditor hiện có). |
| `warningColor`, `alarmColor`, `badColor` | màu | `#f59e0b`, `#dc2626`, `#94a3b8` | |
| `strictData`, `sampleValue` | §3 | | |

Bindable (`BINDABLE_PROPERTIES.NUMERIC_VALUE`): `['value', 'color', 'valueBackground', 'status', 'visible']`. Thứ tự ưu tiên màu: `valueMap.color` > `color` bind/tĩnh > màu trạng thái (`status` / `uncertain`) > theme. Nền: `valueMap.background` > `valueBackground`.

Strict: giá trị = `values.value` nếu `bindingDataState(widget,'value')` là `good|uncertain`; ngược lại “—” theo bảng 3.2 (hoặc `sampleValue` + marker khi được phép). Non-strict: giữ nguyên code cũ cho `layout: 'card'`; các layout mới vẫn dùng chung hàm định dạng nhưng fallback cũ (`config.value ?? 0`) chỉ áp khi không strict. Giá trị `NaN`/`Infinity` ⇒ “—”.

### 4.3 TANK — WaterTank

| Key | Kiểu / giới hạn | Mặc định | Ý nghĩa |
|---|---|---|---|
| `shape` | `'basin' \| 'rect' \| 'cylinder'` | `'basin'` (hình cũ) | `rect`: bể chữ nhật góc vuông; `cylinder`: bồn trụ đứng, nắp/đáy elip. Vẽ bằng SVG JSX `viewBox="0 0 100 100"` `preserveAspectRatio="none"` cho thân + vùng chất lỏng (`<clipPath>` theo thân). |
| `label` (có), `code` | string | | Nhãn thiết bị trên; mã cảm biến cạnh giá trị. |
| `min`, `max` (có) | number | 0 / 100 | `max <= min` ⇒ không vẽ mức, giá trị “—”, `title` `widgets.tank.invalidRange`; không ném lỗi. |
| `decimals`, `unit` (có) | | 0 / `%` | |
| `showScale` | boolean | false | Thang đo bên trái thân. |
| `scaleTicks` | số nguyên 2–11 | 5 | Số vạch (gồm min, max), nhãn định dạng theo `formatLocaleNumber`. |
| `fillColor`/`color` (có, bindable), `emptyColor`, `tankBorderColor`, `textColor` (có), `scaleColor` | màu | | |
| `strictData`, `sampleValue` | §3 | | |

Mức = `(value − min)/(max − min)` kẹp [0, 100%]. Strict và không có reading tốt ⇒ **không vẽ vùng chất lỏng** (không 60/65/0), hiện “—” theo bảng 3.2. Bindable giữ `['value', 'color', 'visible']`.

### 4.4 INDICATOR — trạng thái kết nối SystemHeader

| Key | Kiểu | Mặc định | Ý nghĩa |
|---|---|---|---|
| `strictData` | boolean | — | Bật ba trạng thái. |
| `stateFrom` | `'value' \| 'quality'` | `'value'` | `quality`: online khi reading của tag bind có quality good; dùng để suy kết nối OPC UA/datasource từ một tag bất kỳ của kết nối đó. |
| `label` (có) | string | | “PLC”, “OPC UA”, “Database”. |
| `stateLabels` | `{ on?: {label}, off?: {label}, noData?: {label} }` | `widgets.connection.online/offline/noData` | Text trạng thái (dịch được qua localization dự án). |
| `showStateText` | boolean | true khi strict | Hiện text trạng thái sau nhãn. |
| `colorOn`, `colorOff` (có), `colorNoData` | màu | `#22c55e`, `#ef4444` (strict), `#94a3b8` | Strict: offline đỏ; non-strict giữ `#475569`. |

Bảng trạng thái strict (property dữ liệu = binding đầu tiên trong `['value', 'state']`):

| Dữ liệu | `stateFrom: 'value'` | `stateFrom: 'quality'` |
|---|---|---|
| unbound / pending | noData (chấm rỗng viền xám) | noData |
| bad | off | off |
| uncertain | off | off |
| good | `isActiveState(value)` ? on : off | on |

Config tĩnh `state`/`active` bị bỏ qua khi strict; inspector ẩn toggle “Đang bật” khi strict. Có `role="status"` và text trạng thái để không chỉ dựa vào màu.

### 4.5 PUMP — PumpStatusCard (phần hình và badge tách rời)

| Key | Kiểu | Mặc định | Ý nghĩa |
|---|---|---|---|
| `display` | `'full' \| 'symbol' \| 'badge'` | `'full'` (hình cũ) | `symbol`: chỉ hình thiết bị; `badge`: chỉ badge trạng thái. |
| `symbols` | `{ running?, stopped?, fault?, noData? }` (id SCADA) | tất cả `pid-pumpcentri1` | Ảnh theo trạng thái bằng **ký hiệu SCADA đóng gói** (`scada-symbols.utils.ts`, `assets/scada-symbols/*.svg`). Ký hiệu `pid` được tô theo màu trạng thái (`scadaMaskStyle`); ký hiệu màu cố định hiện nguyên. Id không tồn tại ⇒ placeholder `widgets.symbolMissing`. |
| `stateLabels` | `{ running?, stopped?, fault?, noData?, bad? }` mỗi cái `{label}` | `RUNNING`, `STOPPED`, `FAULT`, `widgets.pump.noData` (“Không có dữ liệu”), `widgets.dataState.bad` | |
| `runningColor`, `stoppedColor`, `alarmColor`, `badgeBackground` (có), `noDataColor` | màu | `#10b981`, `#64748b`, `#ef4444`, —, `#94a3b8` | |
| `strictData`, `sampleValue` | §3 | | `sampleValue` là chuỗi trạng thái (`'running'`). |

Ánh xạ trạng thái (giữ logic hiện có): nguồn = binding đầu tiên trong `['state', 'running', 'value']`; `alarm` bind truthy hoặc chuỗi trong `ALARM_STATES` ⇒ FAULT; `isActiveState(source, deviceActiveStates('PUMP'))` ⇒ RUNNING; còn lại STOPPED. Strict: không reading tốt ⇒ noData (hoặc `bad` ⇒ nhãn “Mất kết nối”), màu `noDataColor`, **không** RUNNING/STOPPED mặc định. Bindable PUMP thêm `'value'` đã có; giữ `DEVICE_BINDABLE`.

“Ảnh theo trạng thái”: chọn ký hiệu SCADA theo trạng thái thay vì `IMAGE_CHANGER` vì (1) asset đã đóng gói vào cả build designer và runtime, (2) có inspector chọn ký hiệu (`IconPickerDialog` tập `scada`), (3) `IMAGE_CHANGER` không có inspector và đang ẩn. Không cần SVG thay thế. Ảnh tự tải lên vẫn làm được bằng `IMAGE_CHANGER` (bind `value`, `states` sửa qua JSON editor) — ghi trong bàn giao như đường nâng cao.

### 4.6 NAVIGATION_BUTTON — mục MainNavigation

| Key | Kiểu | Mặc định | Ý nghĩa |
|---|---|---|---|
| `text` (có) | string | | Nhãn mục. |
| `targetScreenId` (có, renderer đã đọc) | id màn hình | không | **Thêm ô chọn trong inspector** (§6.2). |
| `icon` | tên Lucide | không | Icon 18px trước nhãn. |
| `contentAlign` | `'center' \| 'start'` | `'center'` | Sidebar dùng `start`. |
| `showIcon` (có) | boolean | | Chevron phải; sidebar đặt `false`. |
| `active` | boolean \| không có | không có = tự động | Tự động: active khi `targetScreenId` (hoặc target của action `NAVIGATE_SCREEN`) bằng `widget.screenId`; nếu `widget.screenId` không có (một số đường runtime) ⇒ không active. |
| `activeBackground`, `activeTextColor` | màu | `#2563eb`, `#ffffff` | Mục active: nền xanh dương chữ trắng. |
| `badge` | **bindable** | — | Số lượng (mục Cảnh báo). |
| `hideZeroBadge` | boolean | true | |

Badge: unbound ⇒ ẩn; pending/bad ⇒ “—” màu xám; good ⇒ số nguyên (`formatLocaleNumber(…,0)`), 0 ẩn khi `hideZeroBadge`; > 99 ⇒ “99+”. Pill đỏ `#dc2626` chữ trắng, `aria-label` `widgets.navigation.badge` (“{{count}} cảnh báo”).

Đích hợp lệ = `targetScreenId` hoặc action `NAVIGATE_SCREEN` có target. Hành vi:
- Có action `NAVIGATE_SCREEN`: frame `WidgetRenderer` đã sở hữu click/Enter/role; renderer render nội dung **không tương tác** (`<span>`), tránh lồng nút và hết lỗi hiển thị “disabled” hiện tại.
- Chỉ có `targetScreenId`: `<button type="button">` (giữ phần tử sẵn có) gọi `onNavigate(targetScreenId)`.
- Không có đích: render `aria-disabled="true"`, `title` `widgets.navigation.unset` (“Chưa chọn màn hình đích”), designer có viền nét đứt; không điều hướng, không URL.

### 4.7 REALTIME_TREND — FlowTrendPanel

| Key | Kiểu | Mặc định | Ý nghĩa |
|---|---|---|---|
| `lines` | mảng ≤ 2 `{ label?: string, color?: string }` | `[{color: config.color}]` | Đường 0 ↔ property `value` (hoặc `series`, như cũ); đường 1 ↔ property mới `value2`. |
| `showHeader` | boolean | true | Tắt khi đặt trong SectionPanel. |
| `showLegend` | boolean | true khi `lines.length === 2` | Legend: ô màu + nhãn + giá trị mới nhất (hoặc “—”). |
| `showTimeAxis` | boolean | true | 3 nhãn thời gian (đầu, giữa, cuối) `toLocaleTimeString(locale, {hour, minute, second})`. |
| `unit`, `decimals` | string / 0–6 | | Đơn vị trên trục Y và tooltip. |
| `min`, `max`, `autoScale`, `maxPoints`, `lineWidth`, `showGrid`, `showPoints` (có) | | | |

Bindable: `['value', 'series', 'value2', 'visible']`.

Bộ đệm: mảng `{ t: number, v: [number?, number?] }` trong state component (giống cơ chế hiện có), thêm điểm khi `timestamp` reading của một trong hai tag đổi (lấy từ `tagSnapshot[tagId].timestamp`; không có timestamp ⇒ khi giá trị đổi, như code cũ); `t` = `Date.parse(timestamp)` hoặc `Date.now()`. Giá trị thiếu/bad (strict) ⇒ khoảng trống (polyline tách đoạn). Giới hạn `maxPoints` (2–1000, mặc định 30).

Tooltip: `onPointerMove` trên SVG chọn điểm gần nhất theo x, hiện hộp HTML tuyệt đối (thời gian + giá trị từng đường + đơn vị); `onPointerLeave` ẩn. Có `aria-label` tổng cho SVG (`widgets.trend.summary`). Mẫu: hai mảng điểm mẫu cố định + `SampleDataBadge` khi `useWidgetSampleMode` cho phép và chưa có điểm thật; ngược lại không có điểm ⇒ `ChartNoData` (“Chưa có dữ liệu”).

**Phần cần nâng cấp (c)**: không có API lịch sử/historian. Trend chỉ hiển thị điểm thu được từ khi màn hình mở; tải lại ⇒ mất. Không giả lập lịch sử. Ghi rõ trong bàn giao; liên quan backlog S4-07 (trend buffer) và D15 (historian, đang HOÃN).

### 4.8 ALARM_LIST — ActiveAlarmPanel và RecentEventsPanel

| Key | Kiểu / giới hạn | Mặc định | Ý nghĩa |
|---|---|---|---|
| `listKind` | `'alarms' \| 'events'` | `'alarms'` | `events`: cột sự kiện, không icon cảnh báo, thông điệp trạng thái riêng. |
| `showHeader` | boolean | true | Tắt khi đặt trong SectionPanel. |
| `columns` | mảng `{ key, label?, visible?, width? }`; `key` thuộc tập cố định theo `listKind` | không có ⇒ cột cũ (alarms: time, level, source, message) | Template đặt: alarms `time` “Thời gian”, `source` “Thiết bị”, `message` “Mô tả”, `level` “Mức độ”; events `time` “Thời gian”, `event` “Sự kiện”, `detail` “Chi tiết”, `user` “Người dùng”. Key ngoài tập bị bỏ. |
| `severityLabels` | `{ high?, medium?, low? }` mỗi cái `{label}` | `widgets.severity.high/medium/low` (có) | |
| `severityColors` | `{ high?, medium?, low? }` | `#dc2626`, `#f59e0b`, `#2563eb` | Badge cột `level`. |
| `rows` | **bindable**: mảng object hoặc chuỗi JSON của mảng | — | Nguồn dữ liệu tạm thời: một tag (PLC/gateway) xuất danh sách dạng JSON. |
| `maxRows` | 1–200 | 50 | Cắt bớt sau khi parse. |
| `pagingMode`, `pageSize`, `batchSize`, màu (có) | | | |

Chuẩn hóa mức độ (`normalizeSeverity`): không phân biệt hoa thường, trim: `high|critical|3|cao` → high; `medium|2|trung bình|trung binh` → medium; `low|1|thấp|thap` → low; khác ⇒ text thô, badge trung tính. Cột `time`: chuỗi ISO hợp lệ ⇒ `toLocaleTimeString(locale)`, khác ⇒ giữ nguyên. Ô thiếu ⇒ “—” (đã có `formatCell`). Mọi giá trị ô chuyển `String()`, render bằng `TextBox` (không HTML).

Máy trạng thái (thay `sample = !Array.isArray(config.rows)`):

| Điều kiện | Trạng thái | Hiển thị |
|---|---|---|
| Không có binding `rows` và không có `config.rows` tĩnh, mẫu được phép | sample | Hàng mẫu + `SampleDataBadge` (như cũ). |
| Không có binding `rows` và không có `config.rows`, mẫu không được phép | notConfigured | `ChartNoData` `widgets.alarmList.noSource` / `widgets.eventList.noSource`. |
| Có `config.rows` tĩnh, không binding | static (hành vi cũ, giữ tương thích) | Bảng. Template **không** đặt rows tĩnh. |
| Binding `pending` | loading | `role="status"` `widgets.alarmList.waiting` (“Đang chờ dữ liệu…”). |
| Binding `bad` | error | `role="alert"` `widgets.alarmList.sourceError` (“Mất kết nối nguồn dữ liệu”). |
| Reading tốt nhưng không parse được / không phải mảng / chuỗi > 256 KB | error | `role="alert"` `widgets.alarmList.invalid` (“Dữ liệu không hợp lệ”). |
| Mảng rỗng | empty | `widgets.alarmList.empty` (“Không có cảnh báo đang hoạt động”) / `widgets.eventList.empty`. |
| Mảng có phần tử | data | Bảng; phần tử không phải object bị bỏ. |

Với binding `rows`, máy trạng thái áp dụng bất kể `strictData` (giá trị cũ không được hiện khi bad). Parse bằng `JSON.parse` trong `try/catch` ở `useMemo`, không log (lỗi hiện trên UI).

**Phần cần nâng cấp (c)**: hệ thống không có backend cảnh báo/sự kiện (không model Prisma/module; D15 HOÃN). Binding `rows` chỉ là nguồn được hỗ trợ tạm thời qua tag; “Xem tất cả”, ack, lọc, lịch sử cần API riêng. `features/system/mocks/audit-log.mock.ts` là mock trang quản trị, **không** được dùng.

### 4.9 TEXT — tên người vận hành

`textSource: 'viewer'` (mặc định không có ⇒ hành vi cũ). Khi đặt, `TextWidget` bỏ qua `text`/binding/text template và hiển thị theo §3.4. Inspector `TextDesign` thêm select “Nguồn nội dung: Tĩnh / Người dùng đang đăng nhập”.

## 5. Các template

### 5.1 Đăng ký và tổ chức code

- `layout-templates.constants.ts`: thêm key vào `LAYOUT_TEMPLATE_KEYS`/`LAYOUT_TEMPLATES`, thêm field tùy chọn `group?: 'pumpTank'` vào `LayoutTemplateMeta`. Các key mới (đều `group: 'pumpTank'`):

| Key | Template | fullScreen | Kích thước chèn |
|---|---|---|---|
| `pumpTankOverview` | Màn hình mẫu | true | theo màn hình (thiết kế cho 1680×945) |
| `systemHeader` | T1 SystemHeader | false | 1680×76 |
| `mainNavigation` | T2 MainNavigation | false | 188×869 |
| `sectionPanel` | T3 SectionPanel | false | 480×300 |
| `metricFlowIn`, `metricFlowOut`, `metricTankLevel`, `metricPressure` | T4 MetricCard (4 biến thể) | false | 200×150 |
| `systemStatusPanel` | T5 | false | 340×220 |
| `dailySummaryPanel` | T6 | false | 340×200 |
| `pumpStatusCard` | T7 | false | 360×120 |
| `waterTankBasin`, `waterTankCylinder` | T8 (2 biến thể) | false | 180×240 / 140×260 |
| `sensorFlow`, `sensorPressure`, `sensorLevel` | T9 (3 biến thể) | false | 112×60 |
| `flowTrendPanel` | T10 | false | 640×300 |
| `activeAlarmPanel` | T11 | false | 480×300 |
| `recentEventsPanel` | T12 | false | 480×300 |

- `ProjectTemplatesTab.tsx`: thêm nhóm thứ ba `pumpTank` (tiêu đề `designer.templatesTab.pumpTank` = “Hệ thống bơm & bồn nước”) chứa mọi template có `group === 'pumpTank'`; hai nhóm cũ lọc bỏ các template này. Không đổi luồng chèn.
- Tách helper: chuyển `TemplateNode`, `widget`, `box`, `card`, `text`, `defaultsOf`, `FILL`, `TRANSPARENT`, `TITLE_OFFSET` từ `layout-templates.utils.ts` sang file mới `designer/utils/template-nodes.utils.ts` (export). `layout-templates.utils.ts` (không nằm trong danh sách file người dùng đang sửa) import lại chúng — hành vi template cũ không đổi. Builder mới ở file mới `designer/utils/pump-tank-templates.utils.ts`, export `PUMP_TANK_BUILDERS: Record<PumpTankTemplateKey, (t: TFunction) => TemplateNode>`; `BUILDERS` của `layout-templates.utils.ts` spread nó. Tránh import vòng.
- Màu dùng chung: `PUMP_TANK_COLORS` trong `designer/constants/pump-tank-templates.constants.ts`: `page #eef2f6`, `navy #0b2545`, `navyText #c7d2e3`, `navyMuted #8fa3bf`, `card #ffffff`, `border #d9e1ec`, `primary #2563eb`, `water #38bdf8`, `running #16a34a`, `stopped #64748b`, `fault #dc2626`, `warning #f59e0b`, `text #0f172a`, `muted #64748b`. Đơn vị là mã kỹ thuật (`m³/h`, `bar`, `%`, `rpm`, `A`, `m³`) đặt hằng trong file này (ngoại lệ i18n cho mã kỹ thuật theo `designer-web/AGENTS.md`).
- i18n: `designer.templates.items.<key>.{name,description}` và `designer.templates.content.pumpTank.*` cho mọi nhãn; thêm đủ `vi` (nguồn), `en`, `zh`.
- Mọi widget dữ liệu trong builder có `strictData: true`; builder **không** tạo binding/action (giữ bất biến của test `buildLayoutTemplate`).

### 5.2 Cấu trúc, thuộc tính và binding từng template

Ký hiệu: “cấu hình” = sửa ở inspector tab Thiết kế; “bind” = tab Dữ liệu (`DataBindingPanel`) trên widget con nêu tên. Tên widget con (field `name`) cố định để người dùng tìm trong Layers.

**T1 SystemHeader** — `PANEL "System header"` nền navy, cao 76, flex row căn giữa, gap 16, padding 0/24:
- `ICON "Logo"` (Lucide `droplets`, 44×44, nền `primary`, radius 10, màu trắng) — đổi icon/màu; thay bằng IMAGE nếu có logo tải lên.
- `GROUP "Title"` (cột, fill): `TEXT "System name"` 20px đậm trắng; `TEXT "Plant description"` 13px `navyMuted`.
- `GROUP "Connections"` (hàng, gap 12): 3 × `INDICATOR` `"PLC status"`, `"OPC UA status"`, `"Database status"` (strict, `label` PLC/OPC UA/Database, `stateLabels` Online/Offline/Chưa có dữ liệu, chữ trắng).
- `GROUP "Alarms"`: `ICON "Alarm icon"` (`bell`, vàng) + `NUMERIC_VALUE "Alarm count"` (`layout: 'inline'`, strict, decimals 0).
- `DATETIME "Clock"` (chữ trắng) — đồng hồ client.
- `GROUP "Operator"`: `ICON "Operator icon"` (`circle-user`) + `TEXT "Operator name"` (`textSource: 'viewer'`).

| Thuộc tính | Widget con / key |
|---|---|
| Logo, tên hệ thống, mô tả | `Logo.icon/color`, `System name.text`, `Plant description.text` |
| Nhãn kết nối | `<X> status.label`, `.stateLabels.*.label` |
| Màu nền/chữ, chiều cao | `System header.background`, kích thước; màu chữ từng TEXT |
| Ẩn/hiện khối phải | `visible` từng GROUP |
| **Bind** trạng thái PLC | `PLC status.value` (tag trạng thái/heartbeat do PLC cung cấp; `stateFrom: 'value'`) |
| **Bind** OPC UA | `OPC UA status.value` với `stateFrom: 'quality'` (bất kỳ tag của kết nối OPC UA) |
| **Bind** Database | `Database status.value` — chỉ có khi có tag phản ánh DB; nếu không, luôn “Chưa có dữ liệu” |
| **Bind** số cảnh báo | `Alarm count.value` (tag đếm cảnh báo) |
| Tên người vận hành | tự động từ phiên (§3.4) |

Trạng thái: mỗi kết nối online/offline/chưa có dữ liệu (§4.4); không nguồn ⇒ “Chưa có dữ liệu”, không bao giờ Online mặc định. Số cảnh báo không nguồn ⇒ “—”. Tên không có ⇒ “—”.

**T2 MainNavigation** — `PANEL "Main navigation"` navy, rộng 188, flex column gap 4, padding 16/12; 7 × `NAVIGATION_BUTTON` cao 44, `contentAlign: 'start'`, `showIcon: false`, nền trong suốt, chữ `navyText`, `activeBackground primary`, `activeTextColor #fff`:

| Mục | `name` | `text` | `icon` |
|---|---|---|---|
| Tổng quan | `Nav overview` | Tổng quan | `layout-dashboard` |
| Thiết bị | `Nav equipment` | Thiết bị | `cpu` |
| Xu hướng | `Nav trends` | Xu hướng | `trending-up` |
| Cảnh báo | `Nav alarms` | Cảnh báo | `bell` |
| Lịch sử | `Nav history` | Lịch sử | `history` |
| Báo cáo | `Nav reports` | Báo cáo | `file-text` |
| Cài đặt | `Nav settings` | Cài đặt | `settings` |

Cấu hình: thêm (nhân bản), xóa, sắp xếp (kéo qua sibling — auto layout đọc thứ tự theo vị trí, `auto-layout.utils.ts`), đổi nhãn/icon, chọn màn hình đích (`targetScreenId`), mục active (`active`: tự động/bật/tắt), màu, độ rộng panel. Bind: `Nav alarms.badge` (tag đếm cảnh báo). Mục chưa có đích hiển thị “chưa cấu hình” và không điều hướng (§4.6).

**T3 SectionPanel** — `PANEL "Section"` nền trắng, viền `border` 1px, radius 10, `shadowSize: 'sm'`, `title`, `titleIcon` (`layout-grid`), `viewAll.label` “Xem tất cả”, `headerExtra` rỗng, `autoLayout` flex column padding top `TITLE_OFFSET`/16. Cấu hình: §4.1. Bind: `headerExtra` (tùy chọn). Widget đặt bên trong vẫn chọn/sửa độc lập (container thường).

**T4 MetricCard** — `NUMERIC_VALUE` `layout: 'metric'`, nền trắng, viền, radius 10, strict:

| Biến thể | `label` | `icon` | `unit` | `decimals` | `iconColor` |
|---|---|---|---|---|---|
| `metricFlowIn` | Lưu lượng vào | `arrow-down-to-line` | m³/h | 1 | `primary` |
| `metricFlowOut` | Lưu lượng ra | `arrow-up-from-line` | m³/h | 1 | `primary` |
| `metricTankLevel` | Mức bồn | `cylinder` | % | 1 | `water` |
| `metricPressure` | Áp suất | `gauge` | bar | 2 | `warning` |

Bind: `value`; tùy chọn `status` (rules ngưỡng ⇒ warning/alarm) hoặc `color`. Không dữ liệu ⇒ “—”. Icon không có trong bộ Lucide hiện tại (kiểm tra `iconNames` lúc implement) ⇒ thay bằng `waves`/`droplets` và ghi lại.

**T5 SystemStatusPanel** — SectionPanel “Trạng thái hệ thống” (`titleIcon: 'activity'`), 5 × `NUMERIC_VALUE layout: 'row'` (fill width, strict):

| `name` | `label` | `format` / `unit` | `valueMap` dựng sẵn |
|---|---|---|---|
| `Status mode` | Chế độ hoạt động | text | `1→Tự động` (nền `#dbeafe`, chữ `primary`), `0→Bằng tay` (nền `#f1f5f9`) |
| `Status state` | Trạng thái | text | `1→Đang chạy` (nền `#dcfce7`, chữ `running`), `0→Dừng` (nền `#f1f5f9`, chữ `stopped`), `2→Lỗi` (nền `#fee2e2`, chữ `fault`), `3→Cảnh báo` (nền `#fef3c7`, chữ `#b45309`) |
| `Status pumps` | Số bơm hoạt động | number, 0 | — |
| `Status total flow` | Tổng lưu lượng hôm nay | number, 1, m³ | — |
| `Status runtime` | Thời gian chạy hôm nay | duration | — |

Cấu hình dòng = thêm/xóa/nhân bản widget dòng, đổi `label`/`unit`/`format`/`valueMap` (ValueMapEditor §6.2). Bind riêng `value` từng dòng (tùy chọn `valueBackground`, `color`). Không dữ liệu ⇒ “—” nền trong suốt; giá trị không khớp `valueMap` ⇒ giá trị thô nền trung tính.

**T6 DailySummaryPanel** — SectionPanel “Thống kê trong ngày” (`titleIcon: 'calendar-days'`, `headerExtra: '—'`), 4 × `NUMERIC_VALUE layout: 'row'` căn phải, strict:

| `name` | `label` | `format`/`unit` | `textColor` |
|---|---|---|---|
| `Daily water` | Tổng nước cấp | number 1, m³ | `primary` |
| `Daily pump runtime` | Thời gian chạy bơm | duration | `running` |
| `Daily starts` | Số lần khởi động | number 0 | `text` |
| `Daily alarms` | Số cảnh báo | number 0 | `fault` |

Bind: `value` từng dòng; ngày thống kê = bind `Daily summary.headerExtra` vào tag ngày/kỳ do nguồn cung cấp (Q12: **không** dùng ngày client vì có thể lệch kỳ số liệu; chưa bind ⇒ “—”). Template không có code tính tổng/đếm.

**T7 PumpStatusCard** — `GROUP "Pump"` flex row gap 12 (trong suốt), gồm hai phần độc lập:
- `PUMP "Pump graphic"` `display: 'symbol'`, 72×72, strict, `symbols` mặc định `pid-pumpcentri1`.
- `PANEL "Pump info"` (trắng, viền, radius 8, flex column gap 6, padding 10): hàng 1 = `TEXT "Pump name"` (“Bơm P-101”, fill) + `PUMP "Pump state"` `display: 'badge'` 92×22 strict; hàng 2 = 3 × `NUMERIC_VALUE layout: 'metric'` `icon: ''` cỡ nhỏ: `Pump speed` (Tốc độ, rpm, 0), `Pump current` (Dòng điện, A, 1), `Pump pressure` (Áp suất ra, bar, 2).

Bind: `Pump graphic.state` và `Pump state.state` (cùng tag trạng thái; tùy chọn `alarm`), `Pump speed.value`, `Pump current.value`, `Pump pressure.value`. Hai phần nằm trong GROUP auto layout; muốn đặt rời trên sơ đồ, kéo chúng ra khỏi GROUP (hoặc chèn hai phần riêng trong màn hình mẫu, §7). Ảnh theo trạng thái: `Pump graphic.symbols.*`.

**T8 WaterTank** — `TANK` strict, `showScale: true`, `scaleTicks: 5`, `min 0`, `max 100`, `unit %`, `decimals 1`: `waterTankBasin` `shape: 'rect'`, `label` “Bể nước thô”, `code` `LT-101`; `waterTankCylinder` `shape: 'cylinder'`, `label` “Bồn nước sạch”, `code` `LT-201`. Bind `value` (tùy chọn `color`).

**T9 SensorReadout** — `NUMERIC_VALUE layout: 'readout'` strict, `valueBackground navy`, chữ trắng: `sensorFlow` (`code` FT-101, m³/h, 1), `sensorPressure` (PT-101, bar, 2), `sensorLevel` (LT-101, %, 1). Bind `value`; `status` cho cảnh báo. Ba trạng thái: tốt (chữ trắng), mất kết nối (bad: “—”, viền đỏ nhạt + icon), cảnh báo (`status` warning/alarm hoặc quality uncertain: viền + chấm vàng/đỏ).

**T10 FlowTrendPanel** — SectionPanel “Xu hướng lưu lượng” (`titleIcon: 'chart-spline'`) chứa `REALTIME_TREND "Flow trend"` fill, `showHeader: false`, `lines: [{label: 'Lưu lượng vào', color: primary}, {label: 'Lưu lượng ra', color: running}]`, `unit: 'm³/h'`, `decimals: 1`, `autoScale: true`. Bind `Flow trend.value` và `Flow trend.value2`.

**T11 ActiveAlarmPanel** — SectionPanel “Cảnh báo đang hoạt động” (`titleIcon: 'triangle-alert'`, `viewAll.label` “Xem tất cả”, `headerExtra: '—'`) chứa `ALARM_LIST "Alarm table"` fill, `showHeader: false`, `columns` alarms. Bind `Alarm table.rows` (tag JSON), `Active alarms.headerExtra` (tag đếm), `viewAllScreenId` chọn ở inspector.

**T12 RecentEventsPanel** — SectionPanel “Nhật ký sự kiện” (`titleIcon: 'history'`, `viewAll`) chứa `ALARM_LIST "Event table"` `listKind: 'events'`, `showHeader: false`, `columns` events. Bind `Event table.rows`.

### 5.3 Máy trạng thái của template có dữ liệu (tổng hợp)

| Template | unbound | pending | bad | good | Mẫu (designer / preview demo) |
|---|---|---|---|---|---|
| T1 kết nối | Chưa có dữ liệu | Chưa có dữ liệu | Offline | Online/Offline | không |
| T1 số cảnh báo, T4, T5, T6, T9, thông số T7 | “—” | “—” (chờ) | “—” + mất kết nối | giá trị | `sampleValue` + marker |
| T1 tên vận hành | “—” (runtime) / placeholder (designer) | — | — | tên | placeholder |
| T2 badge | ẩn | “—” | “—” | số (0 ẩn) | không |
| T7 badge/hình | Không có dữ liệu (xám) | như unbound | Mất kết nối | RUNNING/STOPPED/FAULT | `sampleValue` |
| T8 | “—”, không vẽ mức | như unbound | “—” + mất kết nối, không vẽ mức | mức + giá trị | `sampleValue` + badge |
| T10 | Chưa có dữ liệu | Chưa có dữ liệu (đến khi có điểm) | khoảng trống đường | đường | điểm mẫu + badge |
| T11/T12 | Chưa cấu hình nguồn | Đang chờ dữ liệu | Lỗi nguồn | rỗng / bảng; parse lỗi ⇒ Dữ liệu không hợp lệ | hàng mẫu + badge |

## 6. Inspector

### 6.1 Danh sách và nơi chỉnh

- `PANEL`, `TEXT`, `REALTIME_TREND` thuộc `CONTEXTUAL_DESIGN_TYPES` ⇒ sửa `inspector/WidgetDesignPanel.tsx` (`PanelDesign`, `TextDesign`, `ChartDesign`).
- `NUMERIC_VALUE`, `TANK`, `INDICATOR`, `PUMP`, `NAVIGATION_BUTTON`, `ALARM_LIST` dùng `LegacyDesignPanel` trong `WidgetPropertyPanel.tsx` ⇒ mở rộng `renderContent`/`renderTypography`/`renderColors` của từng type. Không chuyển type sang inspector mới (ngoài phạm vi, Sprint 4).
- Control dùng lại: `Input`, `NumberInput`, `SelectControl`, `SegmentedControl`, `ToggleControl`/`InspectorToggle`, `ColorField`/`ColorControl`, `IconPickerDialog` (tập `lucide` cho icon; tập `scada` cho `symbols` của PUMP). Mọi control có `label`.

### 6.2 Control mới

- `inspector/ScreenTargetSelect.tsx`: `SelectControl` liệt kê màn hình của project bằng `useProjectScreens(projectId)` (`features/screens/hooks/useScreens.ts`), lựa chọn đầu “Chưa chọn” (giá trị `''` ⇒ xóa key). Dùng cho `NAVIGATION_BUTTON.targetScreenId` và `PANEL.viewAllScreenId`. Đang tải ⇒ disabled + hint; lỗi ⇒ hint `getErrorMessage`; màn hình đang chọn không còn tồn tại ⇒ hiện mục “Màn hình không tồn tại” để người dùng thấy và đổi.
- `inspector/ValueMapEditor.tsx`: danh sách hàng (giá trị, nhãn, màu chữ, màu nền), thêm/xóa/di chuyển, tối đa 20; giá trị nhập là text, chuỗi số hợp lệ lưu thành number.
- `inspector/ColumnLabelsEditor` (trong `WidgetPropertyPanel.tsx` hoặc file riêng cùng thư mục): với ALARM_LIST, mỗi cột cố định của `listKind` một ô nhãn + toggle hiển thị.

### 6.3 Tab Dữ liệu

`WidgetOperationPanel.tsx`: dưới `DataBindingPanel`, với type trong `STRICT_DATA_TYPES = ['NUMERIC_VALUE','TANK','INDICATOR','PUMP','PANEL','REALTIME_TREND','ALARM_LIST']` (hằng ở `designer/constants/inspector.constants.ts`) thêm `InspectorToggle` “Chỉ hiển thị dữ liệu thực (hiện “—” khi chưa có)” ↔ `strictData`, và với NUMERIC_VALUE/TANK/PUMP ô “Giá trị mẫu (chỉ designer/preview)” ↔ `sampleValue` (rỗng ⇒ xóa key). `BINDABLE_PROPERTIES` (`binding.utils.ts`) cập nhật: `NUMERIC_VALUE` thêm `valueBackground`, `status`; `PANEL: ['headerExtra','visible']`; `NAVIGATION_BUTTON` thêm `badge`; `REALTIME_TREND` thêm `value2`; `ALARM_LIST: ['rows','visible']`. `defaultBindingProperty` thêm `ALARM_LIST → 'rows'`.

## 7. Màn hình mẫu `pumpTankOverview`

### 7.1 Cách giao (Q7) — không ghi DB

Màn hình mẫu là **layout template full-screen** trong cùng gallery. Người dùng: tạo màn hình mới kích thước tùy chỉnh 1680 × 945 (nằm trong `SCREEN_SIZE_MIN/MAX` = 1..16384, `screens/constants/screen.constants.ts`; DTO server `@Max(16384)`), mở tab Templates → nhóm “Hệ thống bơm & bồn nước” → “Tổng quan bơm & bồn nước” → Chèn. `insertTemplate` dựng template theo kích thước màn hình, tạo widget mới, autosave lưu qua API như thao tác thường. **Không seed, không migration, không tạo màn hình qua script.** Màn hình khác kích thước vẫn chèn được nhờ auto layout (chất lượng hiển thị chỉ cam kết ở 1680×945).

Demo: `sampleValue` trong config và mẫu dựng sẵn của renderer, chỉ hiện ở designer và preview khi bật “Dữ liệu mẫu” (§3.3). Runtime/release: mọi khối chưa có nguồn hiển thị trạng thái rõ ràng (“—”, “Chưa có dữ liệu”, “Chưa cấu hình nguồn”).

### 7.2 Bố cục (1680 × 945)

```text
Page  PANEL nền #eef2f6, flex column, gap 0, fill màn hình
├─ System header (T1)                                   1680 × 76
└─ Body  GROUP flex row, fill
   ├─ Main navigation (T2)  rộng 188, cao fill (869); "Tổng quan" active: true
   └─ Content  GROUP grid, columns ['1fr'], rows ['5fr','3fr','4fr'], gap 16, padding 16
      ├─ Row 1  Process  SectionPanel "Sơ đồ công nghệ" (titleIcon workflow), flex row căn giữa
      │   ├─ Raw tank      TANK rect "Bể nước thô" LT-101            rộng 170, cao fill
      │   ├─ Seg in        GROUP column: SensorReadout FT-101 (fill×52) + PIPE ngang (fill×16)   rộng fill
      │   ├─ Manifold in   PIPE dọc                                    rộng 12, cao fill
      │   ├─ Pumps         GROUP column gap 12, rộng 330
      │   │    ├─ Pump 1 row: PUMP symbol "Pump 1 graphic" 64×64 + PANEL "Pump 1 info" (fill)
      │   │    └─ Pump 2 row: PUMP symbol "Pump 2 graphic" 64×64 + PANEL "Pump 2 info" (fill)
      │   ├─ Manifold out  PIPE dọc                                    rộng 12
      │   ├─ Seg mid       GROUP column: SensorReadout PT-201 + PIPE ngang   rộng fill
      │   ├─ Clean tank    TANK cylinder "Bồn nước sạch" LT-201       rộng 130, cao fill
      │   ├─ Seg out       GROUP column: SensorReadout FT-301 + PIPE ngang   rộng fill
      │   └─ Output        GROUP column: ICON factory 48 + TEXT "Đầu ra sản xuất"   rộng 120
      ├─ Row 2  GROUP grid columns ['3fr','3fr','3fr','3fr','5fr','5fr'], gap 16
      │   ├─ 4 × MetricCard (vào, ra, mức bồn, áp suất)
      │   ├─ SystemStatusPanel (T5)
      │   └─ DailySummaryPanel (T6)
      └─ Row 3  GROUP grid columns ['4fr','3fr','3fr'], gap 16
          ├─ FlowTrendPanel (T10)
          ├─ ActiveAlarmPanel (T11)
          └─ RecentEventsPanel (T12)
```

Ở 1680×945: vùng nội dung 1460 × 869; ba hàng ≈ 335 / 201 / 268 px. Mọi kích thước bên trong hàng dùng `fill`/`fr`, phần cố định nhỏ (170, 130, 330, 120, 12) để template vẫn nằm trong khung ở 1280×720 (điều kiện của test `buildLayoutTemplate` hiện có); SensorReadout dùng `width: 'fill'` trong đoạn ống. PIPE: `flowing: false` tĩnh, người dùng bind `flowing` nếu muốn. Builder ghép từ đúng các hàm của §5.2 (ví dụ `systemHeader(t)`, `pumpInfo(t, index)`), không vẽ lại.

Giá trị mẫu của màn hình mẫu (chỉ designer/preview demo): lưu lượng vào 125.4, ra 118.7, mức bồn 72.5, áp suất 3.25; trạng thái: chế độ 1, trạng thái 1, số bơm 2, tổng 2450.5, thời gian chạy 24120 s; thống kê: 2450.5, 48240 s, 6, 3; bể thô 64, bồn sạch 78; bơm 1 `running`, bơm 2 `stopped`; tốc độ 1450/0, dòng 18.6/0, áp suất 3.4/0; sensor 125.4 / 3.25 / 118.7. `INDICATOR` kết nối, số cảnh báo, badge, ngày thống kê: không có mẫu.

## 8. Xử lý lỗi, kiểm tra đầu vào, bất biến

### 8.1 Lỗi theo thao tác

| Thao tác | Điều kiện lỗi | Phục hồi? | Người dùng nhận | Log |
|---|---|---|---|---|
| Chèn template | `LAYOUT_TEMPLATES` không có key / chưa có `state.screen` | Có (no-op) | Không có gì xảy ra (hành vi `insertTemplate` hiện có) | Không |
| Lưu màn hình | Server từ chối (409 version, 404 type, 400 tag) | Có | Luồng autosave/toast hiện có | Hiện có |
| Render giá trị | Kiểu không phải number với `format: 'number'` | Có | Hiện `String(value)`; `NaN/Infinity` ⇒ “—” | Không |
| Parse `rows` | JSON lỗi, không phải mảng, > 256 KB | Có | “Dữ liệu không hợp lệ” (`role="alert"`) | Không (tránh log mỗi lần poll) |
| Icon Lucide / ký hiệu SCADA sai | Tên không có | Có | Icon fallback (`Activity`) / `widgets.symbolMissing` | Không |
| `min >= max` (TANK), `max <= min` (trend) | Cấu hình sai | Có | Không vẽ mức, “—” + `title` giải thích / trend dùng 0..100 như cũ | Không |
| Điều hướng | Không có đích | Có | Mục disabled, tooltip “Chưa chọn màn hình đích” | Không |
| Điều hướng | Đích đã bị xóa | Có | Hành vi runtime hiện có (thông báo đang tải màn hình); inspector hiện “Màn hình không tồn tại” | Không |
| Danh sách màn hình trong inspector | Query lỗi | Có | Hint lỗi (`getErrorMessage`), select disabled | Không |
| Tên người vận hành | Không có phiên | Có | “—” | Không |

Không có thao tác nào fatal; mọi lỗi render là cục bộ trong widget, không throw.

### 8.2 Kiểm tra đầu vào (config đến từ JSON lưu, import hoặc JSON editor ⇒ không tin cậy)

| Đầu vào | Bắt buộc | Kiểu / giới hạn | Sai thì |
|---|---|---|---|
| `strictData` | không | boolean, đúng `true` mới bật | coi như tắt |
| `layout`, `shape`, `display`, `format`, `listKind`, `stateFrom`, `contentAlign` | không | enum | giá trị mặc định |
| `decimals` | không | số nguyên 0–6 | 0 (strict) / hành vi cũ |
| `scaleTicks` | không | số nguyên 2–11 | 5 |
| `maxRows` | không | số nguyên 1–200 | 50 |
| `maxPoints` (có) | không | 2–1000 | 30 |
| `valueMap` | không | mảng ≤ 20 phần tử object có `value` primitive | bỏ phần tử sai, cắt phần dư |
| `columns` | không | mảng; `key` thuộc tập của `listKind` | bỏ cột sai; rỗng ⇒ cột mặc định |
| `lines` | không | mảng ≤ 2 object | bỏ phần dư/sai |
| `stateLabels`, `severityLabels`, `viewAll` | không | object; `label` string ≤ 60 | dùng nhãn mặc định |
| màu | không | string không rỗng (CSS color do trình duyệt xử lý) | mặc định |
| `targetScreenId`, `viewAllScreenId` | không | string không rỗng | coi như chưa cấu hình |
| `sampleValue` | không | number hữu hạn hoặc string ≤ 60 | bỏ qua |
| Reading tag (`value`) | — | unknown | xử lý theo `format`; không phải mảng/JSON với `rows` ⇒ invalid |
| Mỗi hàng `rows` | — | object; giá trị ô chuyển `String()` ≤ 500 ký tự (cắt) | phần tử không phải object bị bỏ |

Không có đầu vào mới ở API server. Server vẫn kiểm `tagId` thuộc project và `type` có trong catalog (không đổi).

### 8.3 Bất biến và lớp sở hữu

| Bất biến | Lớp sở hữu | Lý do |
|---|---|---|
| Runtime không hiện dữ liệu mẫu | FE widget: `useWidgetSampleMode` + chỉ `PreviewPage` cấp provider | Một điểm kiểm soát duy nhất; runtime build không có provider. |
| Strict không hiện 0/config giả | FE renderer + helper `data-state.utils.ts` | Logic hiển thị thuần, test đơn vị được. |
| Reading quality bad không hiện như dữ liệu | `WidgetRenderer` (một chỗ lọc khi strict) | Áp đồng đều cho mọi property bind. |
| Template không mang binding/action | Builder + test `buildLayoutTemplate` hiện có | Template dùng chung mọi project, không được trỏ tag lạ. |
| Tag bind thuộc đúng project | Server `ScreensService.saveDesign` (hiện có) | Biên tin cậy là API. |
| Runtime chỉ đọc tag được tham chiếu | Server `widgetTagReferences` (hiện có) + spec mới | Property bind mới phải được tính. |
| Không điều hướng tới URL cứng | FE renderer chỉ gọi `onNavigate(screenId)` | Tái dùng `navigateToScreen` của preview/runtime. |

## 9. Kiểm thử và xác minh

### 9.1 Test đơn vị/tích hợp mới (Vitest, cạnh file)

- `widgets/utils/data-state.utils.test.ts`: `classifyQuality` (Good/GOOD/GoodLocalOverride/Uncertain…/Bad…/''/undefined); `bindingDataState` 5 trạng thái; `formatLocaleNumber(12.345, 1, 'vi')` = `12,3`; `formatDurationSeconds`.
- `binding-values.utils.test.ts` (đã có, người dùng đang sửa — chỉ thêm case): `requireUsableQuality` bỏ reading bad, giữ uncertain.
- `widgets/components/strict-data-widgets.test.tsx` (mới): với `strictData` và không binding — NUMERIC_VALUE mọi layout, TANK, PUMP badge/symbol, INDICATOR không render “0”, “60”, “Online”, “RUNNING”; render “—”/“Chưa có dữ liệu”; TANK 0..200 value 50 ⇒ `tank-fill` cao 25%, kẹp 0/100%, `max<=min` không lỗi, không fill khi thiếu dữ liệu, hai shape, thang đo bật/tắt; INDICATOR 3 trạng thái × `stateFrom`; PUMP map RUNNING/STOPPED/FAULT, đổi `symbols`; NUMERIC_VALUE `valueMap` màu nền, `status` warning, `bad` hiện mất kết nối; non-strict giữ hành vi cũ (hồi quy: `NUMERIC_VALUE` không strict vẫn “0”, TANK vẫn 60).
- `ControlWidgets` nav: click/Enter với `targetScreenId` gọi `onNavigate('s2')`; không đích ⇒ `aria-disabled`, không gọi; active tự động/ép; nền active; badge unbound ẩn, pending “—”, 0 ẩn, 120 ⇒ “99+”.
- `DataWidgets`: ALARM_LIST/events 4+ trạng thái (notConfigured runtime, loading, error bad, invalid JSON, empty, data), badge mức độ màu, cột cấu hình; designer mẫu có `SampleDataBadge`, runtime không.
- `LineChartWidget`: hai đường, legend, runtime không dữ liệu ⇒ “Chưa có dữ liệu”, preview demo có badge mẫu.
- `PanelWidget`: icon, headerExtra, “Xem tất cả” gọi `onNavigate` ở runtime, ẩn khi thiếu đích ở runtime.
- `TextWidget` viewer: provider tên / null / không provider designer.
- `useWidgetSampleMode`: runtime + không provider ⇒ false; designer ⇒ true; provider true ⇒ true.
- `pump-tank-templates.utils.test.ts`: mọi key build không binding/action, nằm trong khung (bổ sung cho test chung đã lặp qua `LAYOUT_TEMPLATES`); `pumpTankOverview` ở 1680×945: header cao 76, sidebar rộng 188, thứ tự 3 hàng theo y, đủ widget theo tên (2 tank, 2 pump graphic, 3 sensor, 4 metric…); mọi widget dữ liệu có `strictData: true`.
- Runtime không demo: render `RuntimeWidgetCanvas` với widget của `pumpTankOverview` (không provider) ⇒ không có `[data-sample]`, không có text “Dữ liệu mẫu”; các khối hiện “—”/“Chưa có dữ liệu”/“Chưa cấu hình nguồn”.
- `ProjectTemplatesTab.test.tsx`: nhóm “Hệ thống bơm & bồn nước” hiển thị (cập nhật test đếm nếu cần, không bỏ assertion).
- `PreviewPage`: toggle demo thêm/xóa `?demo=1`, băng thông báo hiện khi bật.
- Server (test-only, không đổi code): spec mới `designer-server/src/modules/runtime/widget-access.bindings.spec.ts` khẳng định `widgetTagReferences` trả tag của binding `value2`, `rows`, `badge`, `headerExtra`, `status`, `valueBackground`.

### 9.2 Lệnh theo AGENTS.md

1. Trước khi sửa: chạy `npm run validate` và `npm test` ở `designer-web/` để ghi nhận baseline (working tree đang có nhiều thay đổi của người dùng; lỗi có sẵn phải tách khỏi lỗi mới).
2. Sau khi sửa (`designer-web/`): `npm run validate`, `npm test`, `npm run build`, `npm run build:runtime` (chạm `RuntimeShell`/widget dùng trong runtime).
3. `designer-server/`: `pnpm test -- widget-access` (hoặc `pnpm test`) và `pnpm build` cho spec mới; không chạy migrate/seed.
4. `database/`: không thay đổi ⇒ không có kiểm tra.
5. Không chạy `npm run format`/`lint:fix` toàn package (ghi đè file người dùng đang sửa); nếu `format:check` báo file mới của mình, format riêng file đó bằng `npx prettier --write <file>`.
6. Kiểm tra thủ công (nếu môi trường chạy được): chèn từng template, lưu và tải lại, preview bật/tắt demo, runtime của project đang chạy. Bước không chạy được phải ghi rõ lý do.

## 10. Danh sách file

`designer-web/src/` (★ = file người dùng đang có thay đổi chưa commit theo `baseline-git-status.txt`; chỉ thêm hunk, không hoàn tác/định dạng lại phần của người dùng):

| File | Thay đổi |
|---|---|
| `features/widgets/utils/data-state.utils.ts` (+test) | mới |
| `features/widgets/utils/binding-values.utils.ts` ★ | option `requireUsableQuality` |
| `features/widgets/hooks/useWidgetSampleMode.ts`, `useWidgetViewer.ts`, `hooks/index.ts` | mới / export |
| `features/widgets/components/WidgetRenderer.tsx` ★ | truyền option strict |
| `features/widgets/components/SampleData.tsx` | `SampleValueMarker` |
| `features/widgets/components/DashboardWidgets.tsx` ★ | NUMERIC_VALUE layouts, PANEL header |
| `features/widgets/components/IndustrialWidgets.tsx` ★ | TANK shape/scale/strict, PUMP display |
| `features/widgets/components/IndicatorWidget.tsx` ★ | ba trạng thái |
| `features/widgets/components/ControlWidgets.tsx` ★ | NAVIGATION_BUTTON |
| `features/widgets/components/DataWidgets.tsx` ★ | ALARM_LIST nguồn/trạng thái/cột/events |
| `features/widgets/components/LineChartWidget.tsx` ★ | hai đường, legend, trục, tooltip |
| `features/widgets/components/TextWidget.tsx` | `textSource: 'viewer'` |
| `features/designer/utils/binding.utils.ts` ★ | bindable + default property |
| `features/designer/constants/inspector.constants.ts` | `STRICT_DATA_TYPES` |
| `features/designer/components/WidgetPropertyPanel.tsx` ★ | trường Legacy panel |
| `features/designer/components/inspector/WidgetDesignPanel.tsx` ★ | PANEL/TEXT/CHART |
| `features/designer/components/inspector/ScreenTargetSelect.tsx`, `ValueMapEditor.tsx` | mới |
| `features/designer/components/WidgetOperationPanel.tsx` ★ | toggle strict, giá trị mẫu |
| `features/designer/constants/layout-templates.constants.ts` | key + `group` |
| `features/designer/constants/pump-tank-templates.constants.ts` | mới (màu, đơn vị) |
| `features/designer/utils/template-nodes.utils.ts` | mới (helper tách ra) |
| `features/designer/utils/layout-templates.utils.ts` | import helper, spread builder |
| `features/designer/utils/pump-tank-templates.utils.ts` (+test) | mới |
| `features/designer/components/sidebar/ProjectTemplatesTab.tsx` (+test) | nhóm mới |
| `pages/PreviewPage.tsx` ★ | toggle demo, provider viewer/demo |
| `features/runtime/components/RuntimeShell.tsx` ★ | provider viewer |
| `i18n/locales/vi.ts`, `en.ts`, `zh.ts` ★ | key mới (đủ 3 ngôn ngữ) |

`designer-server/`: chỉ spec test mới (§9.1). `designer-server/prisma/` và `database/`: **không đổi**. Nếu sau này cần widget type mới thì phải có cặp migration Prisma (`designer-server/prisma/migrations/<timestamp>_…`) + SQL độc lập `database/migrations/027_…sql` (chỉ định nghĩa, không chạy) và cập nhật `database/docs` — thiết kế này tránh điều đó.

## 11. Dùng được ngay và phần còn thiếu

| Hạng mục | Trạng thái | Ghi chú |
|---|---|---|
| 12 template + màn hình mẫu, chỉnh qua inspector | Dùng ngay (sau triển khai) | Layout template sẵn có. |
| Giá trị số (metric, sensor, dòng trạng thái, thống kê, thông số bơm), mức bồn | Dùng ngay | Bind tag; “—”/mất kết nối theo quality. |
| Trạng thái PLC | Dùng ngay nếu PLC có tag trạng thái/heartbeat | Bind `value`. |
| Trạng thái OPC UA | Dùng ngay (suy từ quality) | `stateFrom: 'quality'` trên một tag của kết nối. Lỗi kết nối cấp datasource (`errors[]` của snapshot) chưa đưa xuống widget — backlog. |
| Trạng thái Database | **Thiếu API** | Runtime không có tín hiệu sức khỏe DB; health chỉ có ở trang admin. Hiện “Chưa có dữ liệu” trừ khi có tag phản ánh DB. |
| Số cảnh báo (header, badge, panel) | Chỉ qua tag đếm | **Thiếu backend cảnh báo.** |
| Danh sách cảnh báo / sự kiện | Chỉ qua tag JSON (`rows`) | **Thiếu API cảnh báo, ack, nhật ký sự kiện runtime** (D15 HOÃN). |
| Xu hướng 2 series | Dùng ngay (trong phiên) | **Thiếu historian/lịch sử**; tải lại mất dữ liệu (S4-07, D15). |
| Thống kê ngày | Chỉ hiển thị số do nguồn cung cấp | Không có tổng hợp theo ngày ở server. |
| Tên người vận hành | Dùng ngay | Từ phiên runtime/designer; runtime PUBLIC chưa đăng nhập ⇒ “—”. |
| Ảnh bơm theo trạng thái | Dùng ngay | Ký hiệu SCADA đóng gói (không cần SVG thay thế). Ảnh tự tải: `IMAGE_CHANGER` (chưa có inspector — backlog). |
| Ngày giờ | Dùng ngay | Đồng hồ client (`DATETIME`). |
| “Xem tất cả” | Dùng ngay khi có màn hình đích | Trang đích nằm ngoài phạm vi. |

## 12. Rủi ro còn lại

- **Không có ảnh tham chiếu**: bố cục/màu có thể lệch kỳ vọng; giữ mọi màu/kích thước ở hằng và config để chỉnh nhanh.
- **Xung đột với thay đổi đang làm của người dùng**: 18 file ★ trùng phạm vi. Thêm hunk nhỏ, đọc lại file ngay trước khi sửa, kiểm `git diff` so baseline; không stage/commit.
- Template sinh ~110 widget cho màn hình mẫu; `WidgetRenderer` memo theo tag ⇒ poll không re-render toàn màn hình (NFR-4), nhưng thời gian chèn/autosave lần đầu lớn hơn template cũ.
- `widget.screenId` có thể thiếu ở một số đường runtime ⇒ active tự động không bật; template đặt `active: true` tường minh cho “Tổng quan”.
- Nguồn `rows` qua tag JSON phụ thuộc kích thước giá trị tag mà datasource chấp nhận; giới hạn 256 KB/200 hàng.
- Test `buildLayoutTemplate` dựng full-screen ở 1280×720: màn hình mẫu phải vừa khung ở kích thước đó; chữ có thể bị cắt ở 1280×720 (chỉ cam kết 1680×945).
- `property_schema.bindable` trong catalog DB lệch với `BINDABLE_PROPERTIES` FE (đã lệch từ trước, ví dụ PUMP); designer-agent có thể không biết property mới — backlog, không đổi DB trong phạm vi này.
- `config.sampleValue` đi vào snapshot release (không được render). Nếu cần loại hẳn khỏi release, cần thay đổi publish — backlog.
- Một số tên icon Lucide có thể không tồn tại ở phiên bản đã cài; implement kiểm `iconNames` và thay thế, ghi lại trong bàn giao.

## 13. Giả định và quyết định cho câu hỏi mở

- Q1: layout template FE (§2.1). Q2: cấu hình ở mức widget con + nâng cấp opt-in widget có sẵn, không widget type mới. Q3: `strictData` opt-in, không đổi mặc định. Q4: PLC = tag giá trị; OPC UA = quality; Database = thiếu API. Q5: số cảnh báo qua tag; tên từ phiên (§3.4). Q6: nâng `REALTIME_TREND` lên 2 đường trong phiên, lịch sử ghi là thiếu API; không chồng 2 chart. Q7: layout template full-screen, không ghi DB. Q8: `useWidgetSampleMode` + `sampleValue`; preview demo chỉ khi bật. Q9: tag JSON qua `rows`; trạng thái loading/error tạo được từ binding. Q10: ký hiệu SCADA theo trạng thái. Q11: mở rộng `TANK` (`shape`). Q12: ngày thống kê từ tag nguồn, chưa có ⇒ “—”. Q13: 1680×945 hợp lệ. Q14: không dùng component library ⇒ không cần quyền `components.*`; chèn template theo quyền chỉnh sửa màn hình hiện có.
- Không có design review trước đó; chưa có phản hồi review cần xử lý.
