# Điều tra: kiểm soát widget properties trong FINE Designer hiện nay

Chỉ đọc mã nguồn. Không sửa file, không chạy migration/seed, không truy vấn DB thật. Mọi nhận định về dữ liệu DB đều suy ra từ file migration.

## 1. Trả lời ngắn

Hiện tại **không có một nguồn duy nhất** định nghĩa property của widget. Có bốn lớp, và mỗi lớp quyết định một phần khác nhau:

| Lớp | Ở đâu | Quyết định điều gì lúc chạy |
|---|---|---|
| A. Catalog trong DB `widget_definitions` | Migration 003, 012, 016, 018, 007 (HTML), 021 (marker) | (1) `type` có được lưu hay không: phải tồn tại và `is_active`. (2) `default_config` được merge vào `config` khi lưu. (3) `property_schema.bindable/actions` **chỉ** được AI agent kiểm tra. |
| B. Palette frontend (hard-code) | `designer-web/src/features/designer/constants/palette.constants.ts` | Widget nào hiện trong sidebar, kích thước và `defaultConfig` lúc thả lên canvas. Frontend **không gọi** API `/widget-definitions`. |
| C. Inspector frontend (hard-code theo `type`) | `WidgetPropertyPanel.tsx`, `inspector/WidgetDesignPanel.tsx`, `utils/inspector.utils.ts`, `utils/binding.utils.ts` | Control nào hiện cho từng property, property nào được bind tag. |
| D. Renderer frontend (hard-code) | `features/widgets/components/widget-registry.ts` và từng `*Widget.tsx` | Key nào trong `config` thực sự được đọc khi vẽ (cả editor lẫn runtime). |

Ngoài ra còn lớp E là **ScreenDocument / hmi-core** mới ở backend (`designer-server/src/hmi-core`). Lớp này có `PropSpec` kiểu chặt (type/default/options/min/max/bindable). Nhưng widget cũ được bọc thành `builtin:legacy.<TYPE>` với `additionalProps: true`, nên property của chúng **không được kiểm tra**. Editor hiện tại cũng chưa gọi API document.

Kết luận thực tế:
- Muốn đổi **cách hiển thị/chỉnh sửa** một property, sửa ở frontend (lớp C và D).
- Muốn đổi **giá trị mặc định**, phải sửa cả palette frontend (B) và `default_config` trong DB (A). Server merge A *dưới* config mà client gửi lên, nên B thắng với mọi key mà B có.
- Muốn **cho phép một widget type mới được lưu**, bắt buộc phải có dòng trong `widget_definitions` (A).
- Backend **không validate giá trị property** khi lưu từ editor. `config` chỉ cần là object. Chỉ có kiểm tra cho code HTML/script và text template.

## 2. Bằng chứng

### 2.1 Nguồn định nghĩa widget type

**DB / Prisma**
- `designer-server/prisma/schema.prisma` khoảng dòng 301–320: model `WidgetDefinition` (`type` PK, `defaultWidth/Height`, `defaultConfig Json`, `propertySchema Json`, `isActive`, `sortOrder`). Dòng 322–352: `Widget.config Json`, FK `type → widget_definitions.type` (`onDelete: Restrict`).
- `database/migrations/003_add_widget_catalog_and_properties.sql`: tạo bảng và seed khoảng 36 type (TEXT … CIRCUIT_BREAKER). Ở đây `property_schema` chỉ có dạng `{"sections":[...],"bindable":[...],"actions":[...]}`, **không mô tả từng property** (không có kiểu, options, min/max).
- `012_add_advanced_widget_catalog.sql`: IMAGE_CHANGER, TEXT_INPUT, SELECT, RADIO_GROUP, CHECKBOX, ROCKER_BUTTON, LINEAR_GAUGE, DURATION_DISPLAY, QUALITY_DISPLAY, ALARM_INFO.
- `016_add_language_selector_widget.sql`: LANGUAGE_SELECTOR. `018_add_popup_widget.sql`: POPUP. `007_project_code_assets.sql`: HTML.
- `021_screen_documents_components_releases.sql` khoảng dòng 104–111: thêm marker không active `HMI_COMPONENT` và `HMI_CONTAINER`. Bảng `widgets` lúc này được ghi chú là "derived index of documents".
- Bản chạy thực của backend nằm ở `designer-server/prisma/migrations/*` (cùng nội dung, ví dụ `20260918230000_add_widget_catalog_and_properties`). Theo `designer-server/AGENTS.md`, đây là nguồn schema runtime.
- `database/docs/database-schema.md:225`: tài liệu mô tả `property_schema` là "Metadata để Inspector dựng Design, Binding, Actions và States". Thực tế Inspector **không đọc** nó (xem mục 2.3).

**API catalog**
- `designer-server/src/modules/widget-definitions/widget-definitions.controller.ts` dòng 20–56: `GET/POST/PATCH/DELETE /api/widget-definitions`. Các lệnh ghi cần permission `widgets.manage_catalog` (seed cho ENGINEER/ADMIN tại `009_add_role_permissions.sql:37-39`).
- `widget-definitions.service.ts` dòng 45–88: lưu `defaultConfig`/`propertySchema` y như được gửi lên. **Không validate cấu trúc** `propertySchema`.
- Frontend: không có file nào gọi `/widget-definitions`. Chỉ có `designer-agent.types.ts:128-147` khai báo kiểu cho context của agent. Nghĩa là **không có UI quản trị catalog**. Muốn sửa catalog phải dùng API (Swagger) hoặc migration.

**Palette frontend (hard-code)**
- `palette.constants.ts:75` `DEFAULT_PALETTE` và `:231` `EXTENDED_PALETTE_ITEMS`: mỗi item có `type`, `defaultSize`, `defaultConfig` riêng. Các giá trị này **khác** DB. Ví dụ PANEL trên frontend có `background:'#ffffff', radius:12, shadowSize:'sm'`, còn DB có `background:'#0f172a'`. TEXT trên frontend có `fontWeight, align, verticalAlign`, DB có `color:'#f8fafc'`.
- `DesignerCanvas.tsx:1554` dùng `payload.defaultConfig ?? defaultConfig(payload.type)`. Dòng 2175–2200 có thêm một bảng default thứ ba (TEXT/BUTTON/RECTANGLE/INDICATOR/GAUGE/ICON) làm fallback.
- `utils/palette.utils.ts:21-43` `localizeWidgetDefaults`: dịch các field text mặc định qua key i18n `widgets.defaults.<TYPE>.<field>`.

**hmi-core (mô hình document mới)**
- `designer-server/src/hmi-core/types.ts` khoảng dòng 200–245: `PropSpec` (`type, default, label, bindable, translatable, options, min, max, unit, group`) và `ComponentManifest.props` / `additionalProps`.
- `hmi-core/builtins.ts:509-540`: `LEGACY_NATIVE_TYPES` (danh sách hard-code thứ ba). `legacyRecord()` tạo manifest với `LEGACY_BINDABLE` cố định và `additionalProps: true`.
- `hmi-core/document.ts:268` `checkPropValue` và `:357-364`: prop không khai báo chỉ sinh warning khi `additionalProps=false`. Với widget legacy thì bỏ qua hoàn toàn.

**Lớp nào thắng lúc chạy:** Palette frontend quyết định thứ người dùng thấy và giá trị mặc định ban đầu. DB quyết định type có được lưu không và bù các key còn thiếu. Renderer quyết định key nào có tác dụng.

### 2.2 Backend: lưu và kiểm tra property

- Editor lưu bằng `PUT /api/screens/:id/design` (`designer-web/src/features/screens/services/screen.service.ts:22`). Hàm xử lý là `ScreensService.saveDesign` (`designer-server/src/modules/screens/screens.service.ts:143`).
  - Dòng 215–230: lấy `widgetDefinition` theo type với `isActive: true`. Thiếu thì trả 404 `Active widget definition not found: <TYPE>`. Gọi `validateWidgetCode` cho htmlSource/script.
  - Dòng 233–237: `assertTextTemplateTags`, kiểm tra tag trong text template.
  - Dòng 239–260: kiểm tra binding tag tồn tại và cùng project. **Không** kiểm tra `binding.property` có thuộc `propertySchema.bindable` hay không.
  - Dòng 283–294: `persistedConfig = { ...definition.defaultConfig, ...(previousConfig nếu đang sửa locale khác), ...widget.config }`. Đây là chỗ duy nhất `default_config` của DB tác động khi lưu thủ công.
  - Phần sau đó: đồng bộ `widget_translations` (dịch các key text) và `widget_bindings` / `widget_actions`.
  - Dòng 512–550: `syncDocumentFromWidgets` chuyển các row widget thành ScreenDocument (`convertLegacyScreen`) trong cùng transaction.
- DTO `designer-server/src/modules/screens/dto/save-screen-design.dto.ts:60-62`: `config` chỉ có `@IsOptional() @IsObject()`. Binding `property` là `@IsString()`, `bindingType ∈ READ/WRITE/TWO_WAY`.
- Endpoint CRUD từng widget: `modules/widgets/widgets.service.ts` dòng ~67 và ~139 cũng merge `defaultConfig`. Dòng 196 tìm definition.
- Kết quả: **không có validation giá trị property theo definition** (kiểu, enum, min/max, key hợp lệ) trên luồng lưu thủ công.
- Document API (`modules/hmi/hmi.controller.ts:46-53`, `GET/PUT /screens/:id/document`) có validate qua `validateDocument`, nhưng frontend hiện **không gọi** API này. `documents.service.ts:238-241` khi chiếu document về bảng widgets chỉ giữ type legacy nếu type đó có trong `widget_definitions`, ngược lại dùng `HMI_COMPONENT`.
- Release/runtime: `modules/hmi/releases.service.ts:145-152` chụp lại các row `widgets` (kèm `definition` gồm type/name/category/icon, bindings, actions) vào `widgetsByScreen`. Runtime vẽ từ snapshot này.

**AI designer agent**
- `designer-agent/dto/agent-design-operation.dto.ts:20-58`: thao tác `ADD_WIDGET | UPDATE_WIDGET | REMOVE_WIDGET | UPDATE_SCREEN`. `widget` dùng lại `ScreenDesignWidgetDto`, nên `config` vẫn chỉ là object tự do.
- `designer-agent.service.ts:620-635`: đưa `widgetDefinitions` (gồm `defaultConfig`, `propertySchema`) vào context của LLM.
- `designer-agent.service.ts` khoảng dòng 813–920: **đây là chỗ duy nhất dùng `propertySchema`**. Type phải active. Binding phải nằm trong `bindable`. Action phải nằm trong `actions` (nếu khai báo). Sau đó `position` và `config` được bù từ `defaultWidth/Height/defaultConfig`. Cuối cùng vẫn lưu qua `saveDesign`.
- Prompt hướng dẫn: `designer-agent.resource.ts:9-10` ("omit config keys equal to defaultConfig", "Use only active widget types"). `agent-skills.ts:17`.

### 2.3 Frontend: inspector, binding, render

**Inspector**
- `features/designer/components/WidgetPropertyPanel.tsx:45-75`: tab `design` hiện `WidgetDesignPanel` nếu `type ∈ CONTEXTUAL_DESIGN_TYPES`, ngược lại hiện `LegacyDesignPanel` (dòng 81–~320, chuỗi `if (type === 'GAUGE')…` hard-code key như `min/max/unit/strokeWidth/title`). Tab `data` hiện `WidgetOperationPanel`.
- `utils/inspector.utils.ts:37-59`: `CONTEXTUAL_DESIGN_TYPES` (PANEL, TEXT, ICON, IMAGE, BUTTON, SWITCH, các input, PROGRESS_BAR, CHART, REALTIME_TREND, TAG_TABLE…). Dòng 9–34: helper `readOptions`, `configString/Number/Boolean` với fallback hard-code.
- `inspector/WidgetDesignPanel.tsx:63-103`: `switch(type)` chuyển sang `PanelDesign`, `TextDesign`, `ButtonDesign`, `InputDesign`, `SelectionControlDesign`, `ProgressDesign`, `ChartDesign`, `TableDesign`… (dòng 137–1191). Mỗi component tự chọn control (`FigmaColorPill`, `FigmaNumberField`, `SelectControl`, `OptionListEditor`…) và tự gọi `onConfigChange({ key: value })`.
- Không có cơ chế "dựng control từ schema". Loại control cho mỗi property được **viết tay** trong JSX.
- `JsonEditorPanel.tsx` cho phép sửa JSON thô của widget. Đây là cách duy nhất chỉnh key chưa có control.
- `WidgetOperationPanel.tsx`: phân quyền hiển thị (`config.access.allowedRoleIds`), `closeOnBackdrop` của popup, actions, và mở `DataBindingPanel`.

**Binding tag**
- `utils/binding.utils.ts:44-78` `bindablePropertiesOf(widget)`: đọc `widget.definition?.propertySchema.bindable` trước, sau đó fallback sang bảng `byType` hard-code. Nhưng response của screen chỉ select `definition: { type, name, category, icon }` (`screens.service.ts:31-37`, giống ở `releases.service.ts:148`), **không có `propertySchema`**. Vì vậy trong editor, danh sách property bind được **luôn là bảng hard-code** này.
- `binding.utils.ts:11-42` `defaultBindingProperty`: property mặc định khi kéo tag vào.
- Dùng ở `DataBindingPanel.tsx:85,126` và `BulkBindingDialog.tsx:68`. `InlineTagBinding.tsx` / text template xử lý token `{Tag}` bên trong text.
- Lúc render: `features/widgets/utils/binding-values.utils.ts:98-110` `resolveWidgetBindingValues` ghi đè `values[binding.property] = applyTransform(tagValue, binding)` cho binding READ/TWO_WAY. Có rules dạng `">= 80 → #f59e0b"` (dòng 10–66).

**Render**
- `features/widgets/components/widget-registry.ts:42-113`: map `type → component` (một danh sách hard-code nữa, có cả alias chữ thường). Type lạ dùng fallback.
- `WidgetRenderer.tsx:54` lấy component. Dòng 141–180: wrapper đọc các key chung như `background, borderColor, borderStyle, borderWidth, strokeHidden, radius, opacity, shadowSize, overflow, flipX/Y`. Mỗi `*Widget.tsx` tự đọc key riêng của nó.
- Runtime: `pages/RuntimePage.tsx` chỉ bọc `RuntimeShell`. `features/runtime/components/RuntimeShell.tsx:212` lấy `snapshot.widgetsByScreen[screenId]` rồi đưa vào `RuntimeWidgetCanvas` → cùng `WidgetRenderer`. Editor và runtime dùng chung renderer, nên key nào renderer không đọc thì không có tác dụng ở cả hai nơi.

## 3. Công thức thực hiện

### (a) Thêm một property mới cho widget có sẵn (ví dụ `GAUGE.thresholdColor`)
1. Renderer: đọc key mới trong component tương ứng (ví dụ `features/widgets/components/GaugeWidget.tsx`), có fallback.
2. Inspector: thêm control.
   - Nếu type nằm trong `CONTEXTUAL_DESIGN_TYPES`: sửa hàm `*Design` tương ứng trong `inspector/WidgetDesignPanel.tsx`.
   - Nếu không: sửa nhánh `if (type === …)` trong `LegacyDesignPanel` (`WidgetPropertyPanel.tsx`).
   - Thêm nhãn i18n `designer.properties.*` trong file locale của designer-web.
3. Default (nếu cần): thêm vào `defaultConfig` trong `palette.constants.ts`. Đồng thời tạo **migration mới** cập nhật `default_config` trong `widget_definitions`: `designer-server/prisma/migrations/<ts>_…/migration.sql` cộng bản sao trong `database/migrations/0NN_….sql`, rồi cập nhật `database/docs` nếu cần. Không sửa migration cũ.
4. Nếu property bind được tag:
   - Thêm vào `bindablePropertiesOf.byType` (`binding.utils.ts`). Đây là bảng editor thực sự dùng.
   - Thêm vào `property_schema.bindable` trong DB (migration). Bước này **bắt buộc** nếu muốn AI agent dùng được, vì agent sẽ từ chối binding không có trong danh sách.
   - Nếu là input ghi tag, kiểm tra thêm `LEGACY_BINDABLE` trong `hmi-core/builtins.ts`.
5. Nếu là text cần dịch: kiểm tra key có nằm trong danh sách mà `extractTranslatableValues` (`common/localization/widget-localization`) nhận ra, và trong `LOCALIZABLE_KEYS` (`documents.service.ts:29`). Thêm key vào `DEFAULT_TEXT_FIELDS` (`palette.utils.ts:4`) nếu là text mặc định.
6. Test: test renderer/inspector (vitest trong designer-web), `pnpm test` cho server nếu sửa backend.

### (b) Đổi default hoặc options của một property
- Default khi thả widget mới: `palette.constants.ts` (`defaultConfig` / `defaultSize`) và i18n `widgets.defaults.<TYPE>.*`. Nếu item không có `defaultConfig` thì sửa `defaultConfig()` trong `DesignerCanvas.tsx:2175`.
- Default phía server (bù key thiếu, dùng cho AI agent và CRUD `/widgets`): migration mới `UPDATE widget_definitions SET default_config = … WHERE type = …`. Có thể dùng tạm `PATCH /api/widget-definitions/:type` (cần `widgets.manage_catalog`), nhưng như vậy là drift so với migration.
- Fallback khi config thiếu key: hằng số trong renderer và trong `configNumber(...)` của inspector. Phải sửa cả hai cho khớp.
- Options (enum như `variant`, `objectFit`, font, shadow): hard-code trong JSX của inspector hoặc trong `constants/inspector.constants.ts` (`INSPECTOR_FONT_*`, `WIDGET_SHADOW_SIZES`). Options dữ liệu của SELECT/RADIO nằm trong `config.options` và được sửa bằng `OptionListEditor.tsx`.
- Widget đã lưu **không tự cập nhật** khi đổi default, vì config đã được merge và lưu cứng vào `widgets.config`.

### (c) Thêm một widget type mới
1. DB: migration mới (Prisma `designer-server/prisma/migrations/<ts>_add_<x>_widget/migration.sql` cộng `database/migrations/0NN_add_<x>_widget.sql`) insert vào `widget_definitions` (type, name, category, icon, default size/config, `property_schema` với `sections/bindable/actions`, sort_order), theo mẫu `016`/`018` (`ON CONFLICT DO UPDATE`). Bỏ bước này thì lưu sẽ lỗi 404.
2. Renderer: tạo component trong `features/widgets/components/`, đăng ký trong `widget-registry.ts`.
3. Palette: thêm item trong `DEFAULT_PALETTE` hoặc `EXTENDED_PALETTE_ITEMS`, cùng icon lucide và i18n `designer.palette.items.<TYPE>` / `widgets.defaults.<TYPE>.*`.
4. Inspector: thêm vào `CONTEXTUAL_DESIGN_TYPES` và một case hoặc hàm `*Design` trong `WidgetDesignPanel.tsx`, hoặc dựa vào `LegacyDesignPanel` / JSON editor.
5. Binding: thêm vào `defaultBindingProperty` và `bindablePropertiesOf.byType` (`binding.utils.ts`).
6. Backend hmi-core: thêm type vào `LEGACY_NATIVE_TYPES` (`hmi-core/builtins.ts:509`), và vào `LEGACY_INPUT_TYPES` nếu là input. Nếu thiếu, `legacyComponentRef` đổi type thành `UNKNOWN` khi chuyển sang document (`syncDocumentFromWidgets`), và khi chiếu ngược lại row sẽ thành `HMI_COMPONENT`. Kiểm tra cả `legacy-converter.ts`.
7. Đặc thù: popup có kiểm tra kích thước riêng (`assertPopupWidgetBounds`). Action hợp lệ khai báo trong `property_schema.actions`.
8. Kiểm tra: `pnpm build` và `pnpm test` (server), test vitest và build (web), áp migration trên DB local đã xác nhận.

## 4. Lỗ hổng và rủi ro

1. **Nhiều nguồn sự thật bị lệch nhau.** Danh sách type nằm ở 4 nơi: DB, `palette.constants.ts`, `widget-registry.ts`, `LEGACY_NATIVE_TYPES`. Default config nằm ở 3 nơi: DB, palette, `DesignerCanvas.defaultConfig()`. Bindable nằm ở 3 nơi: DB `property_schema`, `binding.utils.byType`, `LEGACY_BINDABLE`. Các nơi này đã lệch nhau. Ví dụ LED trên frontend cho bind `state`, còn DB chỉ có `value,color,visible`. Hậu quả: binding người dùng tạo tay được lưu bình thường, nhưng AI agent sẽ từ chối cùng binding đó.
2. **`RADIO` (và `CHECKBOX_GROUP`) có trên frontend nhưng không có trong migration nào.** `RADIO` nằm trong palette (`palette.constants.ts:174`) và registry, nhưng không thấy trong `widget_definitions` seed. `saveDesign` sẽ trả 404 `Active widget definition not found: RADIO`, trừ khi DB được thêm thủ công. Điều này chưa kiểm chứng trên DB thật. `OPC_UA_DASHBOARD` cũng có trong registry/hmi-core nhưng không có trong migration.
3. **`property_schema` gần như không được dùng.** Inspector không đọc nó. `bindablePropertiesOf` có đọc nhưng API không trả về field này. Tài liệu `database-schema.md:225` mô tả sai so với thực tế.
4. **Không có validation giá trị property phía server** cho luồng editor và agent. `config` là JSON tự do, nên client có thể lưu key hoặc kiểu sai (chỉ HTML/script/text-template được kiểm tra). PropSpec của hmi-core có sẵn nhưng widget legacy được miễn (`additionalProps: true`).
5. **Không có UI quản trị catalog.** Sửa qua `PATCH /api/widget-definitions` sẽ làm DB lệch khỏi migration. Service không validate `propertySchema`.
6. **Đổi default không áp dụng cho widget đã lưu.** Default được "đóng băng" vào `widgets.config` lúc lưu.
7. **Đang trong giai đoạn chuyển tiếp sang ScreenDocument.** Mỗi lần lưu, document được sinh lại từ widget rows (`syncDocumentFromWidgets`). Thêm type mới mà quên `LEGACY_NATIVE_TYPES` sẽ làm document chứa `builtin:legacy.UNKNOWN`.

## 5. Khuyến nghị (chưa thực hiện)

1. **Chọn một nguồn sự thật cho metadata property.** Phương án gọn nhất trong cấu trúc hiện tại: tạo một registry TypeScript dùng chung (ví dụ `features/widgets/widget-definitions.ts`). Mỗi type khai báo `{ defaultSize, defaultConfig, props: PropSpec-like, bindable, actions, designPanel }`, rồi sinh palette, `bindablePropertiesOf`, `CONTEXTUAL_DESIGN_TYPES` từ đó. Phía DB giữ `widget_definitions` đồng bộ bằng migration, và thêm một test so sánh danh sách type / bindable giữa frontend và migration để chặn drift.
2. Trả `propertySchema` trong `designWidgetInclude` (hoặc cho frontend tải `/widget-definitions` một lần), để `bindablePropertiesOf` dùng DB thay vì bảng hard-code. Khi làm vậy cần đồng bộ lại `bindable` trong DB trước, nếu không sẽ thu hẹp lựa chọn binding của người dùng.
3. Thêm migration cho `RADIO` (và kiểm tra `CHECKBOX_GROUP`, `OPC_UA_DASHBOARD`), hoặc bỏ chúng khỏi palette.
4. Ở server, áp dụng cùng kiểm tra `bindable/actions` của agent cho `saveDesign`, ở mức warning trước. Lâu dài, khai báo `PropSpec` cho các native widget trong `hmi-core/builtins.ts` để `validateDocument` kiểm tra được kiểu và min/max.
5. Cập nhật `database/docs/database-schema.md` cho đúng vai trò thực tế của `property_schema`.
