# Kiểm kê Widget & Properties: FE hardcode hay DB?

> Điều tra read-only trên working tree hiện tại (bao gồm các thay đổi chưa commit trong `designer-web/`, ví dụ `palette.constants.ts`, `widget-registry.ts`, `widget.types.ts`). Không kết nối DB, không chạy migration/seed; mọi kết luận về runtime là suy ra từ code.

## 1. Trả lời ngắn

**Kiến trúc hybrid, nhưng phần quyết định nằm ở FE hardcode.**

| Khía cạnh | Nguồn thật sự được dùng |
|---|---|
| Danh sách widget trên palette (kéo thả) | **FE hardcode**: `DEFAULT_PALETTE` (`designer-web/src/features/designer/constants/palette.constants.ts:75`). FE **không gọi** `GET /api/widget-definitions` ở đâu cả. |
| Renderer (vẽ widget ở designer/preview/runtime) | **FE hardcode**: `widgetRegistry` (`designer-web/src/features/widgets/components/widget-registry.ts:42-109`). |
| Property panel / inspector (field nào sửa được) | **FE hardcode**: `WidgetDesignPanel.tsx` (21 type "contextual") + `LegacyDesignPanel` trong `WidgetPropertyPanel.tsx:79` (các type cũ). Không đọc `property_schema`. |
| Danh sách property bind được tag | **FE hardcode** trên thực tế: `bindablePropertiesOf` (`designer-web/src/features/designer/utils/binding.utils.ts:44-77`) có nhánh đọc `widget.definition.propertySchema.bindable`, nhưng backend chỉ trả `definition { type, name, category, icon }` (`screens.service.ts:31-33`, `widgets.service.ts:17-19`) ⇒ nhánh DB **không bao giờ chạy**, luôn rơi vào map `byType` hardcode. |
| Danh sách type hợp lệ khi lưu | **DB**: `PUT /screens/:id/design` từ chối type không có row `is_active = true` trong `widget_definitions` (`screens.service.ts:215-230`, lỗi 404 `Active widget definition not found`). FK `widgets.type → widget_definitions.type` (migration 003). |
| Default config khi lưu | **Cả hai, DB bị trộn ngầm**: server merge `{...definition.defaultConfig, ...previousConfig, ...config_từ_FE}` (`screens.service.ts:284-292`). FE gửi config của palette ⇒ key FE thắng, nhưng **mọi key DB mà FE không gửi sẽ bị chèn vào config đã lưu**. |
| Default width/height | FE (palette) luôn gửi size; DB `default_width/height` chỉ dùng khi thiếu position (`screens.service.ts:330-331`, `widgets.service.ts:303-304`). |
| AI Designer Agent | **DB**: đọc `widgetDefinitions` (type, defaultConfig, propertySchema) từ DB (`designer-agent.service.ts:620-634`) và validate type theo DB (`designer-agent.service.ts:813-830`). DTO `agent-design-operation.dto.ts` không có list type hardcode. |

**Ai thắng lúc runtime?** Runtime render bằng `widgetRegistry` của FE, đọc `widget.config` đã lưu trong DB (= DB `default_config` ⊕ palette FE ⊕ chỉnh sửa của user), các key thiếu thì dùng fallback hardcode trong từng renderer. Nghĩa là: **FE quyết định widget nào tồn tại trên UI và property nào sửa/hiển thị được; DB chỉ quyết định type nào được phép lưu và "rò" thêm default key vào config.**

Muốn kiểm soát property hôm nay ⇒ phải sửa code FE (palette + inspector + renderer + `binding.utils.ts`). Sửa row DB qua `PATCH /api/widget-definitions/:type` (quyền `widgets.manage_catalog`, `widget-definitions.controller.ts:44-48`) chỉ ảnh hưởng: merge default khi lưu, validate type, và context của AI agent; **không** đổi palette/inspector.

## 2. Bằng chứng

### 2.1 DB / Prisma

- Bảng `widget_definitions` (`type` PK, `name`, `category`, `icon`, `default_width`, `default_height`, `default_config` JSONB, `property_schema` JSONB, `is_active`, `sort_order`): `database/migrations/003_add_widget_catalog_and_properties.sql:4-21`; Prisma `model WidgetDefinition` `designer-server/prisma/schema.prisma:301-320`.
- `property_schema` chỉ có dạng thô `{"sections":[...],"bindable":[...]}` (đôi khi `"actions":[...]`). **Không có** định nghĩa property chi tiết (label, kiểu dữ liệu, options, group). Kiểu dữ liệu chỉ suy ra từ giá trị JSON trong `default_config`.
- Các migration thêm widget (SQL độc lập và Prisma giống nhau; đã diff 003/012 = trùng khớp):

| Migration SQL (`database/migrations/`) | Prisma migration (`designer-server/prisma/migrations/`) | Type |
|---|---|---|
| `003_add_widget_catalog_and_properties.sql:40-75` | `20260918230000_add_widget_catalog_and_properties` | 36 type gốc |
| `007_project_code_assets.sql:13-14` | `20260924000000_project_code_assets` | `HTML` |
| `012_add_advanced_widget_catalog.sql:9-18` | `20260925210000_add_advanced_widget_catalog` | 10 type nâng cao |
| `016_add_language_selector_widget.sql` | `20260930000000_add_language_selector_widget` | `LANGUAGE_SELECTOR` |
| `018_add_popup_widget.sql` | `20261002000000_add_popup_widget` | `POPUP` |
| `021_screen_documents_components_releases.sql:107-111` | `20261005000000_screen_documents_components_releases` | `HMI_COMPONENT`, `HMI_CONTAINER` (`is_active=false`, category `system`) |

  Tổng: **51 row** trong DB. Seed (`database/seeds/001_demo_data.sql`, `designer-server/prisma/seed.ts`) **không** thêm widget definition, chỉ tạo widget instance dùng type có sẵn (LED, GAUGE, TEXT, PANEL, PIPE…).
- API: module `widget-definitions` (`designer-server/src/modules/widget-definitions/`) có đủ CRUD `GET/POST/PATCH/DELETE /api/widget-definitions`. FE không có service/hook nào gọi endpoint này (grep `widget-definitions` trong `designer-web/src` = 0 kết quả).
- `designer-server/src/hmi-core/builtins.ts:509-516` có thêm danh sách hardcode `LEGACY_NATIVE_TYPES` (dùng cho ScreenDocument v2/legacy converter, `documents.service.ts:238-241`). Danh sách này **không có** `PANEL`, `GROUP`, `POPUP`, `RADIO`, `CHECKBOX_GROUP` nhưng có `OPC_UA_DASHBOARD`.

### 2.2 Frontend

- Type union: `designer-web/src/features/widgets/types/widget.types.ts:5-73` (`WidgetType`, kèm alias chữ thường cho JSON cũ, kết thúc bằng `(string & {})` nên không ràng buộc).
- Palette: `DEFAULT_PALETTE` (16 item, hiện trên sidebar qua `DesignerSidebar.tsx:331`) và `EXTENDED_PALETTE_ITEMS` (29 item, **không** hiện trên sidebar, chỉ dùng làm default cho layout template `layout-templates.utils.ts:50-53`).
- Renderer: `widget-registry.ts:42-109`; type không có trong registry rơi về fallback.
- Inspector: `CONTEXTUAL_DESIGN_TYPES` (`designer/utils/inspector.utils.ts:37-59`) → `WidgetDesignPanel.tsx`; còn lại → `LegacyDesignPanel` (`WidgetPropertyPanel.tsx:79-347`).
- Bindable: `binding.utils.ts:10-77` (`defaultBindingProperty`, `bindablePropertiesOf`).
- Tab Data/Operation: `WidgetOperationPanel.tsx` (bindings, actions, HTML/script asset, `closeOnBackdrop` của POPUP).
- Runtime: `RuntimePage.tsx` → `RuntimeShell` → `RuntimeWidgetCanvas`/`WidgetRenderer` (cùng registry với designer).

### 2.3 Property chung cho mọi widget

| Nhóm | Key | Nguồn |
|---|---|---|
| Cột DB của `widgets` | `name`, `x`, `y`, `width`, `height`, `rotation`, `zIndex`, `visible`, `locked`, `parentWidgetId` | `schema.prisma:322-351`, migration 003 |
| Frame/hiệu ứng (đọc ở `WidgetRenderer.tsx`) | `background`, `borderColor`, `borderWidth`, `borderStyle`, `radius`, `opacity`, `shadowSize` (`none/sm/md/lg`, `inspector.constants.ts:24`), `flipX`, `flipY`, `strokeHidden`, `overflow` | FE hardcode; inspector `FigmaDesignSections.tsx` (Appearance/Fill/Stroke/Effects) |
| Typography (TEXT + nhiều control) | `fontFamily`, `fontSize`, `fontWeight`, `fontStyle`, `lineHeight`, `letterSpacing`, `align`, `verticalAlign`, `wrap`, `textOverflow`, `color` | `widgets/utils/text-style.utils.ts:31-54`, `TypographySectionModern` |
| Auto layout (PANEL/GROUP và con) | `autoLayout`, `layoutItem` | `FigmaDesignSections.tsx:485`, `designer/types/auto-layout.types.ts` |
| Code | `htmlAssetId`, `htmlSource`, `scriptAssetId` | `WidgetRenderer.tsx`, trigger DB `validate_widget_code_references` (migration 007) |
| Phân quyền runtime | `access.allowedRoleIds` | `features/runtime/utils/widget-access.utils.ts:4-12` |
| Binding / Action | bảng `widget_bindings` (`property`, `binding_type` READ/WRITE/TWO_WAY, `config`), `widget_actions` (`event`, `action`, `target`, `config`) | `schema.prisma:374-404` |

## 3. Bảng widget chi tiết

Ký hiệu cột: **Palette FE** = default trong `palette.constants.ts` (dòng). **DB** = `default_config` + size trong migration. **Property FE** = key renderer đọc ∪ key inspector ghi (ngoài nhóm chung ở 2.3). **Bindable FE** = map `byType` trong `binding.utils.ts:52-75` (fallback `['value','visible']`). **Bindable DB** = `property_schema.bindable` (hiện không được FE dùng).

### 3.1 Basic / Layout

| Type | Palette FE (size; config) | DB (file; size; default_config) | Property FE (renderer/inspector) | Bindable FE / DB | Ghi chú lệch |
|---|---|---|---|---|---|
| TEXT | `:86` 180×40; `text:'Text', fontSize:16, fontWeight:400, align:'center', verticalAlign:'middle'` | 003:40; 180×40; `text, fontSize:16, color:'#f8fafc'` | `text`, `label` + typography (`TextWidget.tsx`, `TextTemplateField`) | `text,color,visible` / `text,visible,color` | DB chèn `color:'#f8fafc'` khi lưu; FE phải vá bằng `LEGACY_DEFAULT_TEXT_COLOR` (`text-style.utils.ts:57-75`). |
| IMAGE | `:94` 320×180; `src:'', objectFit:'contain'` | 003:42; 200×140; giống | `src`, `alt`, `objectFit`, `objectPosition` | `src,opacity,visible` / `src,visible,opacity` | Chỉ lệch size. |
| IMAGE_CHANGER | `:241` (extended) 200×140; `src, value:'off', states:[]` | 012:9; giống | `src`, `alt`, `states`, `value` | fallback `value,visible` / `value,src,visible` | Không có inspector riêng (Legacy panel, không có content field). |
| ICON | `:105` Lucide 64×64 `iconSet:'lucide', icon:'activity', color:'#2563eb', strokeWidth:2`; `:116` SCADA 120×120 `iconSet:'scada', symbol:'centrifugal-pump'` | 003:43; 48×48; `icon:'circle', color:'#f8fafc'` | `iconSet`, `icon`, `symbol`, `color`, `size`, `strokeWidth`, `absoluteStrokeWidth`, `alt` | fallback / `color,visible` | Item SCADA không gửi `color` ⇒ khi lưu bị chèn `color:'#f8fafc'` + `icon:'circle'`. Symbol P&ID tô bằng `config.color` (`DashboardWidgets.tsx` IconWidget) ⇒ nguy cơ symbol bị tô gần trắng sau khi lưu. Nút "clear" màu (`WidgetDesignPanel.tsx`, `onConfigChange({color: undefined})`) cũng sẽ bị DB ghi đè lại. *Suy luận từ code, chưa chạy thử.* |
| RECTANGLE | `:249` (ext) 180×100; `fill:'#ffffff', stroke:'#dbe3ef'` | 003:44; 160×100; `fill:'#1e293b', stroke:'#475569'` | `fill`, `stroke`, `strokeWidth` | fallback / `fill,stroke,visible` | Màu khác (DB theo theme tối cũ); FE ghi đè nên không lộ. Inspector fallback `#1e293b/#64748b`. |
| ELLIPSE | `:257` (ext) 100×100; như RECTANGLE | 003:45; như RECTANGLE | như RECTANGLE | fallback / `fill,stroke,visible` | Như trên. |
| LINE | `:265` (ext) 220×2; `stroke:'#dbe3ef', strokeWidth:2` | 003:46; 160×2; `stroke:'#94a3b8', strokeWidth:2` | `stroke`, `strokeWidth` | fallback / `stroke,visible` | Lệch size/màu. |
| HTML | `:233` (ext) 320×180; `{}` | 007:13; 320×180; `{}`; **không có `property_schema`** | `htmlAssetId`, `htmlSource`, `scriptAssetId` | fallback / — | Khớp. |
| PANEL | `:78` 420×260; `background:'#ffffff', borderColor:'#dbe3ef', borderWidth:1, radius:12, shadowSize:'sm'` | 003:47; 320×220; `background:'#0f172a', borderColor:'#334155'` | `title`, `description`, `titleColor`, `dividerColor` + frame + autoLayout | fallback / `visible` | Màu DB theme tối; FE ghi đè. |
| GROUP | `:291` (ext) 420×260; `background:'transparent', borderColor:'#94a3b8', borderWidth:1, radius:8` | 003:48; 320×220; `{}` | Dùng `PanelWidget` (registry `:73`) | fallback / `visible` | Lệch size/config. |
| POPUP | `:273` (ext) 600×400, `defaultVisible:false`; `title, background, borderColor, borderWidth:1, radius:8, backdropColor, closeOnBackdrop:true` | 018; 600×400; giống hệt | `title`, `backdropColor`, `closeOnBackdrop` | fallback / `visible` | Khớp. Server mặc định `visible = type !== 'POPUP'` (`screens.service.ts:333`). |

### 3.2 Controls / Navigation

| Type | Palette FE | DB | Property FE | Bindable FE / DB | Ghi chú lệch |
|---|---|---|---|---|---|
| BUTTON | `:128` 150×48; `text:'Button', variant:'primary'` | 003:49; 140×48; giống | `text`, `label`, `icon`, `iconPosition`, `variant`, `hoverBackground`, `pressedBackground`, `disabledBackground`, `disabled`, `textColor`, `fontSize`, `align` | `text,disabled,visible` / giống | Lệch size. |
| PUSH_BUTTON | `:308` (ext) 150×48; `text:'Start', variant:'primary'` | 003:50; 140×48; `text:'Push', confirm:false` | như BUTTON (`ButtonWidget`) | `text,disabled,visible` / `disabled,visible` | DB chèn `confirm:false` — FE không đọc `confirm` (key chết). |
| TOGGLE_BUTTON | `:316` (ext) 150×48; `textOn:'Running', textOff:'Stopped', value:true` | 003:51; 140×48; `textOn:'On', textOff:'Off'` | `textOn`, `textOff`, `value`, `state`, `activeBackground`, `activeTextColor`, `background`, `borderColor`, `textColor`, `fontSize` | `value,state,disabled,visible` / `value,disabled,visible` | Lệch text. |
| SWITCH | `:136` 130×48; `label:'Enable', value:true` | 003:52; 96×48; `label:'Switch'` | `label`, `value`, `state`, `textOn`, `textOff`, `activeColor`, `inactiveColor`, `thumbColor`, `textColor`, `size` (sm/md/lg) | `value,state,disabled,visible` / `value,disabled,visible` | Lệch size. |
| NUMERIC_INPUT | `:144` 160×44; `value:50, unit:'%'` | 003:53; 160×48; `value:0, step:1, decimals:0` | `value`, `placeholder`, `decimals`, `unit`, `unitColor`, `dividerColor`, `background`, `borderColor`, `radius`, `textColor`, `fontSize` | `value,disabled,visible` / giống | DB chèn `step:1` (FE không đọc `step` ở NumericInput). |
| TEXT_INPUT | `:152` 220×44; `value:'', placeholder:'Enter value'` | 012:10; giống | `value`, `placeholder`, `label`, `maxLength`, `padding` + field style | fallback / `value,disabled,visible` | Khớp. |
| SELECT | `:160` 220×44; `value:'auto', options:[Automatic/Manual]` | 012:11; giống | `value`, `options[{label,value}]`, `placeholder` + field style | fallback / `value,options,disabled,visible` | Khớp. |
| **RADIO** | `:174` 40×40; `value:true` | **KHÔNG CÓ** | `label`, `value`, `options`, `boxSize`/`size`, `activeColor`/`checkedColor`, `inactiveColor`/`uncheckedColor`, `checkColor`/`dotColor`, `labelColor`, `orientation`, `gap` | fallback `value,visible` | **Nằm trên palette mặc định nhưng không có row DB ⇒ lưu màn hình có RADIO bị 404.** |
| RADIO_GROUP | không có trên palette | 012:12; 260×48; `value:'auto', options:[Auto/Manual]` | như RADIO (`RadioGroupWidget`) | fallback / `value,options,disabled,visible` | Chỉ có trong DB + registry; không thêm được từ sidebar. |
| CHECKBOX | `:182` 40×40; `value:true` | 012:13; 150×40; `label:'Enabled', value:true` | như RADIO | fallback / `value,disabled,visible` | DB chèn `label:'Enabled'` khi lưu ⇒ checkbox 40×40 vốn không label sẽ hiện chữ "Enabled" (CheckboxWidget đọc `config.label`, `ControlWidgets.tsx:261`). *Suy luận từ code.* |
| **CHECKBOX_GROUP** | không có trên palette | **KHÔNG CÓ** | như RADIO (`CheckboxGroupWidget`) | fallback | Chỉ có trong type/registry/inspector (thay đổi chưa commit). |
| ROCKER_BUTTON | `:324` (ext) 180×48; `value:50, step:1, unit:'%'` | 012:14; giống | `value`, `unit` (+ fontSize, textColor ở legacy panel) | fallback / `value,disabled,visible` | Khớp. |
| SLIDER | không có palette | 003:54; 220×48; `min:0, max:100, step:1` | `value`, `min`, `max`, `color`, `textColor` | `value,disabled,visible` / giống | Chỉ DB + registry. |
| NAVIGATION_BUTTON | `:332` (ext) 170×48; `text:'Overview'` | 003:61; 160×48; `text:'Open screen'`; schema `actions:["navigate_screen"]` | `text`, `targetScreenId`, `showIcon`, `background`, `borderColor`, `textColor`, `fontSize` | `text,disabled,visible` / *(không có `bindable`)* | Lệch text/size. |
| POPUP_BUTTON | `:299` (ext) 170×48; `text:'Open Popup', variant:'primary'` | 003:62; 160×48; `text:'Open popup'`; `actions:["open_popup","close_popup"]` | như NAVIGATION_BUTTON | `text,disabled,visible` / *(không có)* | Lệch nhỏ. |
| LANGUAGE_SELECTOR | `:340` (ext) 52×52; `color:'#2563eb', iconSize:22` | 016; giống | `color`, `iconSize` | fallback / `visible` | Khớp. |

### 3.3 Display

| Type | Palette FE | DB | Property FE | Bindable FE / DB | Ghi chú lệch |
|---|---|---|---|---|---|
| NUMERIC_VALUE | không có palette | 003:41; 160×64; `value:0, decimals:1, unit:''` | `label`, `value`, `unit`, `decimals`, `trend`, `icon`, `iconColor`, `iconBackground`, `trendColor`, `trendBackground`, `labelColor`, `textColor`, `fontSize` | `value,color,visible` / giống | Chỉ DB + registry. |
| LED | `:348` (ext) 80×60; `label:'Status', state:'on'` | 003:55; 80×80; `label, colorOn:'#22c55e', colorOff:'#475569'` | `label`, `state`, `active`, `colorOn`, `colorOff`, `fontSize`, `textColor` | `value,color,state,visible` / `value,color,visible` | DB chèn `colorOn/colorOff` (trùng fallback inspector, vô hại). |
| INDICATOR | không có palette | 003:56; 120×64; `label, state:'off'` | như LED | `value,state,color,visible` / giống | Chỉ DB + registry. |
| PROGRESS_BAR | `:192` 240×52; `label:'Efficiency', value:87, unit:'%', color:'#2563eb'` | 003:57; 220×48; `min:0, max:100, value:0, unit:'%'` | `value`, `min`, `max`, `label`, `showValue`, `decimals`, `unit`, `orientation`, `color`, `trackColor`, `barHeight`, `barRadius`, `textColor` | `value,color,visible` / giống | DB thêm min/max (trùng fallback). |
| GAUGE | không có palette | 003:58; 240×240; `min:0, max:100, value:0, unit:''` | `value`, `min`, `max`, `unit`, `color`, `trackColor`, `textColor` | `value,color,visible` / giống | Chỉ DB + registry. |
| LINEAR_GAUGE | `:356` (ext) 260×80; `label, min:0, max:100, value:50, unit:'%', color` | 012:15; giống | `label`, `value`, `min`, `max`, `unit`, `color` (+`trackColor` ở inspector, renderer không đọc) | fallback / `value,color,visible` | Khớp. Inspector có `trackColor` mà renderer không dùng. |
| TANK | `:380` (ext) 130×240; `value:65, unit:'%', fillColor:'#38bdf8'` | 003:59; 140×260; `min:0, max:100, value:0, unit:'%'` | `value`, `unit`, `min`, `max`, `label` (inspector), `fillColor`, `emptyColor`, `tankBorderColor`, `textColor` | `value,color,visible` / `value,fillColor,visible` | Bindable lệch (`color` vs `fillColor`). Renderer không đọc `min/max/label`. |
| DATETIME | `:388` (ext) 200×44; `{}` | 003:60; 180×48; `format:'yyyy-MM-dd HH:mm:ss'` | `text`, `iconColor`, `textColor` | fallback / `visible` | DB chèn `format` nhưng renderer không đọc (key chết). |
| DURATION_DISPLAY | `:364` (ext) 180×44; `value:3661` | 012:16; giống | `value` | fallback / `value,visible` | Khớp. |
| QUALITY_DISPLAY | `:372` (ext) 260×84; `label, value:98, target:100, tolerance:5, unit:'%'` | 012:17; giống | `label`, `value`, `target`, `tolerance`, `unit`, `decimals` | fallback / `value,target,visible` | Khớp. |

### 3.4 Data

| Type | Palette FE | DB | Property FE | Bindable FE / DB | Ghi chú lệch |
|---|---|---|---|---|---|
| CHART | `:202` "Bar Chart" 460×260; `color:'#2563eb'` | 003:63; 480×280; `chartType:'line'` | `chartType` (line/bar), `value`, `min`, `max`, `autoScale`, `showGrid`, `color`, `gridColor` | `value,series,visible` / `series,visible` | Palette gọi là "Bar Chart" nhưng renderer chỉ vẽ cột khi `chartType==='bar'` (`BarChartWidget.tsx:16`), DB còn chèn `'line'`. |
| REALTIME_TREND | `:210` "Line Chart" 500×260; `title, color` | 003:64; 560×320; `timeWindowSeconds:300, refreshRateMs:1000` | `title`, `value`, `color`, `unit`, `lineWidth`, `maxPoints`, `showGrid`, `showPoints`, `autoScale`, `min`, `max`, `gridColor`, `textColor`, `secondaryTextColor`, `fontSize` | `value,series,visible` / `series,visible` | DB chèn 2 key renderer không đọc; FE dùng `maxPoints` thay vì time window. |
| TAG_TABLE | `:218` "Table" 420×240; `title:'Table'` | 003:66; 560×320; `pageSize:20` | `title`, `rowSource`, `pagingMode`, `pageSize`, `batchSize`, `striped`, `rowHeight`, `headerHeight`, `cellPadding`, `gridLines`, `headerFontSize`, `fontSize`, `headerBackground`, `headerColor`, `textColor`, `dividerColor`, cột/ô (`TagTableEditor`, `tag-table.utils.ts`) | fallback / *(không có)* | DB chèn `pageSize:20` trong khi inspector mặc định 5 ⇒ sau khi lưu số dòng/trang đổi. |
| ALARM_LIST | không có palette | 003:65; 640×320; `showAcknowledged:true, pageSize:20` | `title`, `rows`, `pagingMode`, `pageSize`, `batchSize`, `fontSize`, `titleColor`, `textColor`, `headerBackground`, `iconColor` | fallback / *(không có)* | `showAcknowledged` không được đọc. |
| ALARM_INFO | `:396` (ext) 420×120; `title, severity, message, source` | 012:18; giống | `title`, `severity`, `message`, `source`, `time` | fallback / *(không có)* | Khớp. |
| **OPC_UA_DASHBOARD** | không có palette | **KHÔNG CÓ** | `title`, `projectId` | fallback | Chỉ registry/type FE + `LEGACY_NATIVE_TYPES` backend. Không lưu được qua `PUT /design`. |

### 3.5 Industrial

Tất cả dùng `IndustrialWidget` (trừ TANK/PIPE). Property FE chung: `label`, `state`, `running`, `alarm`, `runningColor`, `stoppedColor`, `alarmColor`, `badgeBackground`, `badgeColor`.

| Type | Palette FE (ext) | DB (003) | Bindable FE / DB | Ghi chú |
|---|---|---|---|---|
| MOTOR | `:404` 120×120; `label:'Motor', state:'running'` | :67; 120×120; `state:'stopped'` | `state,value,color,visible` / `running,alarm,visible` | Bindable khác tên hoàn toàn. |
| PUMP | `:412` 120×120; `state:'running'` | :68; `state:'stopped'` | như MOTOR | như trên |
| VALVE | `:420` 100×100; `state:'open'` | :69; `state:'closed'` | `state,value,color,visible` / `open,alarm,visible` | |
| CONVEYOR | `:436` 260×90; `state:'running'` | :71; 260×80; `state:'stopped'` | fallback / `running,alarm,visible` | |
| FAN | `:444` 120×120; `state:'running'` | :72; `state:'stopped'` | `state,value,color,visible` / `running,speed,alarm` | |
| SENSOR | `:452` 110×110; `state:'normal'` | :73; 100×100 | fallback / `value,alarm,visible` | |
| HEATER | `:460` 120×120; `state:'on'` | :74; `state:'off'` | fallback / `running,temperature,alarm` | |
| CIRCUIT_BREAKER | `:468` 120×140; `state:'closed'` | :75; 100×140; `state:'open'` | fallback / `closed,trip,alarm` | |
| PIPE | `:428` 200×28; `direction:'horizontal', flowing:true` | :70; 180×24; `flowing:false` | fallback / `flowing,color,visible` | Property FE: `direction`, `flowing`, `color`, `flowColor`, `flowHighlightColor`, `borderColor`. |
| TANK | xem 3.3 | | | |

### 3.6 Type hệ thống (chỉ DB)

| Type | DB | FE |
|---|---|---|
| HMI_COMPONENT | 021:109, `is_active=false` | Không có trong registry; chỉ là row chiếu của ScreenDocument v2 (`documents.service.ts:255-260`). |
| HMI_CONTAINER | 021:110, `is_active=false` | như trên |

## 4. Drift giữa FE và DB

**Widget chỉ có ở FE (không có row DB):**
1. `RADIO` — có trên `DEFAULT_PALETTE` (`palette.constants.ts:174`). Lưu màn hình chứa widget này sẽ lỗi 404 tại `screens.service.ts:226-230`. Mức nghiêm trọng cao nhất. (Không kiểm tra được DB thật; nếu ai đó đã thêm row thủ công qua API thì không lỗi.)
2. `CHECKBOX_GROUP` — registry/type/inspector (thay đổi chưa commit), không có palette, không có DB.
3. `OPC_UA_DASHBOARD` — registry/type, không có DB.
4. `FRAME`, `CONTAINER` — có trong `CONTEXTUAL_DESIGN_TYPES`/`WidgetDesignPanel` nhưng không có registry/palette/DB (code chết).

**Widget chỉ có ở DB + registry (không thêm được từ sidebar):** `NUMERIC_VALUE`, `SLIDER`, `INDICATOR`, `GAUGE`, `ALARM_LIST`, `RADIO_GROUP`. Ngoài ra 29 item `EXTENDED_PALETTE_ITEMS` có trong DB nhưng cũng không hiện trên sidebar (chỉ qua layout template, AI agent, JSON editor).

**`LEGACY_NATIVE_TYPES` backend** (`hmi-core/builtins.ts:509-516`) thiếu `PANEL`, `GROUP`, `POPUP`, `RADIO`, `CHECKBOX_GROUP`, đây là danh sách hardcode thứ ba.

**Default config DB bị chèn ngầm vào widget khi lưu (FE không gửi key):**
- TEXT `color:'#f8fafc'` (FE đã có workaround).
- ICON (SCADA) `color:'#f8fafc'`, `icon:'circle'` → nguy cơ tô màu P&ID sai; nút xoá màu không có tác dụng lâu dài.
- CHECKBOX `label:'Enabled'` → label hiện ra sau khi lưu.
- TAG_TABLE `pageSize:20` (inspector mặc định 5).
- CHART `chartType:'line'` (palette ghi "Bar Chart").
- Key chết (FE không đọc): PUSH_BUTTON `confirm`, NUMERIC_INPUT `step`, DATETIME `format`, REALTIME_TREND `timeWindowSeconds/refreshRateMs`, ALARM_LIST `showAcknowledged`.
- Hệ quả chung: không xoá được một key mà DB có default, vì set `undefined` sẽ bị DB default ghi lại khi lưu.

**Default khác giá trị (FE ghi đè nên không lộ, nhưng AI agent thấy giá trị DB):** PANEL/RECTANGLE/ELLIPSE/LINE màu theme tối; SWITCH/TOGGLE_BUTTON/PUSH_BUTTON/NAVIGATION_BUTTON text; state thiết bị công nghiệp (running vs stopped, open vs closed…); và hầu hết default size (PANEL, IMAGE, ICON, BUTTON, SWITCH, PROGRESS_BAR, CHART, REALTIME_TREND, TAG_TABLE, TANK, DATETIME, PIPE, CIRCUIT_BREAKER, LED, SENSOR, CONVEYOR, GROUP…).

**Bindable lệch:** UI dùng `byType` hardcode, AI agent dùng `property_schema.bindable` của DB. Lệch rõ ở MOTOR/PUMP/FAN/VALVE (`state,value,color` vs `running/open,alarm`), TANK (`color` vs `fillColor`), HEATER/CIRCUIT_BREAKER, NAVIGATION/POPUP_BUTTON (DB không có `bindable`), và mọi type thiếu trong `byType` (fallback `value,visible`).

**Metadata property:** DB không có label/kiểu/options/group của từng property; FE định nghĩa ngầm trong JSX của inspector (label i18n `designer.properties.*`, `designer.inspector.fields.*`, options inline như `objectFit`, `pagingMode`, `gridLines`, `size` sm/md/lg).

## 5. Kết luận & đề xuất (chưa thực hiện)

1. **Kết luận:** property widget hiện **được kiểm soát bằng code FE** (palette + inspector + renderer + `binding.utils.ts`). DB catalog là "nguồn phụ" cho validation khi lưu, merge default và AI agent. Có 3 danh sách type độc lập: DB `widget_definitions`, FE (`widget.types.ts`/`palette.constants.ts`/`widget-registry.ts`), backend `LEGACY_NATIVE_TYPES`.
2. **Sửa ngay (bug):** thêm migration (cả `database/migrations/` và `designer-server/prisma/migrations/`) cho `RADIO` (và `CHECKBOX_GROUP` nếu sẽ đưa vào palette, `OPC_UA_DASHBOARD` nếu còn dùng), hoặc bỏ RADIO khỏi palette. Nên thêm test e2e lưu màn hình với mọi type trong `DEFAULT_PALETTE`.
3. **Đồng bộ default:** chọn một nguồn. Phương án ít rủi ro: migration cập nhật `default_config` DB cho khớp palette FE (TEXT bỏ `color`, ICON bỏ `icon/color`, CHECKBOX bỏ `label`, TAG_TABLE `pageSize`, CHART…) và bỏ key chết. Hoặc ngừng merge `definition.defaultConfig` trong `screens.service.ts:284-292` khi FE đã gửi config đầy đủ.
4. **Muốn quản lý property từ một nơi (dài hạn):** mở rộng `property_schema` thành schema đầy đủ (key, label i18n, type, default, options, group, bindable), trả nó trong `definition` của API (`screens.service.ts:31-33`, `widgets.service.ts:17-19`) và thêm hook `useWidgetDefinitions` gọi `GET /api/widget-definitions` để palette/inspector/binding đọc từ đó; giữ renderer ở FE. Lúc đó `bindablePropertiesOf` sẽ tự dùng nhánh DB.
5. **Trước mắt, nếu vẫn hardcode FE:** gom các hằng (palette default, bindable `byType`, danh sách type) về một file registry duy nhất ở FE và thêm unit test so sánh với một snapshot export từ migration để phát hiện drift.
