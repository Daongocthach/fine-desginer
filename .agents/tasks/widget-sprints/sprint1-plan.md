# Sprint 1 — Làm cho đúng (CHỈ Sprint 1)

Nguồn chi tiết: `/Users/finepro/Workspace/fine-designer/.agents/tasks/widget-sprints/plan.md` (§0 quy tắc, §1 D1–D16, Sprint 1 S1-01..S1-10) và `/Users/finepro/Workspace/fine-designer/.agents/tasks/widget-sprints/checklist.json`. File này không mở lại quyết định thiết kế; khi có chỗ chưa rõ, plan.md là chuẩn.

## 0. Reconciliation (trạng thái git lúc lập plan)

- Nhánh `main`, HEAD `e1f3a88`. `git status --short` chỉ có 2 mục untracked: `.agents/tasks/widget-sprints/` và `.agents/tasks/widget-ux-review.md`. `git diff --stat` rỗng → KHÔNG có thay đổi code đang dở nào trong working tree.
- Công việc "có sẵn" của người dùng (CHECKBOX_GROUP, palette, widget-registry, widget.types, auto-scale checkbox/radio) đã được người dùng commit trước khi run cũ bị dừng: `e1792d2` (register CHECKBOX_GROUP: `widget-registry.ts`, `widget.types.ts`, `inspector.utils.ts`, `DesignerLayersPanel.tsx`, `WidgetPropertyPanel.test.tsx`), `207baeb` (auto-scale ICON/CHECKBOX/RADIO: `ControlWidgets.tsx`, `DashboardWidgets.tsx`, `WidgetDesignPanel.tsx`, `widget-styles.test.tsx`, palette ICON bỏ `size`). Đây là baseline; sửa chồng lên, không revert hành vi auto-scale hay CHECKBOX_GROUP.
- Run cũ không để lại partial edit nào: không có migration 026 (`database/migrations` dừng ở `025_add_tag_list_index.sql`, Prisma dừng ở `20261009000000_add_tag_list_index`), không có file test mới, `checklist.json` S1-01..S1-10 đều `done: false`. → Không tái sử dụng partial code; làm S1-01..S1-10 từ đầu.
- Soát lại anchor của plan.md với code hiện tại: khớp. Ghi chú bổ sung:
  - `binding-values.utils.ts:136-144`: `PREFERRED_BOUND_PROPERTIES = ['value','text','active','state','visible']` + fallback `Object.values(values)[0]` → đúng bug B3.
  - `WidgetRenderer.tsx`: check `widget.visible` ở dòng 53 trước khi resolve binding; `actionEnabled` đọc `widget.config.disabled`; frame style đọc `widget.config` (dòng ~142-167).
  - `BarChartWidget.tsx`, `LineChartWidget.tsx` hiện KHÔNG destructure prop `runtime` (WidgetRenderer đã truyền `runtime` cho mọi renderer) → phải thêm.
  - `WidgetOperationPanel.tsx`: `DEFAULT_ROLES` dòng 29, fallback dòng 66, `useProjectLanguages` dòng 9/53-62, `GripVertical` dòng 2/114.
  - `WidgetAccessSection.tsx` không dùng role giả → không cần sửa.
  - `src/constants/routes.ts` KHÔNG có route cài đặt runtime của dự án → S1-06 chỉ hiện thông báo, không thêm link.
  - `screens.service.ts:285-294` merge `definition.defaultConfig` → bug default leak. `widgets.service.ts:67,139` merge default ở `POST /widgets` (giữ theo D5); `widgets.service.ts:~303` là `createPosition` (chỉ fallback kích thước), không phải merge config → không sửa.
  - `OPC_UA_DASHBOARD`: chỉ có trong `widget.types.ts`, `widget-registry.ts`, `hmi-core/builtins.ts`; không có trong palette, không có row DB, AI agent không sinh → KHÔNG thêm vào migration 026 (không ai tạo được widget này từ FE nên không có màn hình đang lưu bị 404).
  - CHECKBOX_GROUP chưa có trong `DEFAULT_PALETTE` và chưa có row DB → migration 026 thêm row (để màn hình/agent dùng được); việc đưa vào palette KHÔNG thuộc Sprint 1.

## 1. Quyết định áp dụng (mang từ plan.md §1, không chọn lại)

- D1 effective config `{...widget.config, ...boundValues}` truyền cho renderer; prop `value`/`values` giữ nguyên.
- D2 `visible` bound falsy: runtime → không render; designer → render mờ `opacity-40` + `data-bound-hidden`. `disabled` bound truthy → khoá action và `config.disabled=true`.
- D3 `isActiveState(value, activeStates?)` trong `widget-values.utils.ts`: bật = `true`, số ≠ 0, chuỗi (trim, không phân biệt hoa thường) `1,true,on,running,open,active,yes`; tắt = `false`, `0`, `null/undefined`, `''`, `0,false,off,stopped,closed,inactive,no,standby,normal`; chuỗi lạ → tắt. `activeStates` cho phép renderer thiết bị (ví dụ CIRCUIT_BREAKER coi `closed` là bật) — Sprint 1 chỉ cần tham số, không sửa renderer thiết bị.
- D4 `primaryBindingValue` chỉ theo `['value','text','active','state','checked','running','open']`; không fallback `Object.values()[0]`; không bao giờ lấy `visible/disabled/color/opacity`.
- D5 không merge `default_config` ở `PUT /screens/:id/design`; giữ merge ở `POST /widgets` và designer-agent; migration 026 dọn key rò/chết; không migrate `widgets.config` đã lưu; FE chỉ vá đọc ICON SCADA `color:'#f8fafc'`.
- D15 alarm backend/historian hoãn; Sprint 1 chỉ: runtime không hiện dữ liệu giả, ALARM gắn nhãn "Dữ liệu mẫu".
- D16 không tái cấu trúc workflow; loop hiện tại thực thi file này.

## 2. Quy tắc thực thi (tóm tắt plan.md §0)

- Làm trực tiếp trên `/Users/finepro/Workspace/fine-designer`. KHÔNG `git checkout/restore/stash/reset/add/commit/push`. Không đọc/in `.env`. Không `prisma migrate`, seed, reset DB.
- Không sửa `dist/`, `dist-runtime/`, `node_modules/`, `*.tsbuildinfo`, Prisma Client.
- Chuỗi UI mới qua `t()`, thêm key vào cả `/Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/vi.ts`, `en.ts`, `zh.ts`. UI dùng shadcn trong `designer-web/src/common/components/ui/` (`Badge`, …) + Tailwind token.
- Format chỉ file mình sửa: FE `npx prettier --write <file>`, BE `pnpm exec prettier --write <file>`; lint BE `pnpm exec eslint <file>` (không `--fix`). Không chạy `npm run format`, `npm run lint:fix`, `pnpm lint`.
- Test FE: Vitest + `renderWithProviders` (`/Users/finepro/Workspace/fine-designer/designer-web/src/test/render.tsx`), locale test mặc định `vi`. Test BE: Jest spec cạnh service.
- Xong task → đặt `done: true` cho id tương ứng trong `checklist.json`.

## 3. Task (theo thứ tự phụ thuộc)

- [ ] 1. **S1-01 — `primaryBindingValue` + truthiness LED (QW1, B3).**
  Thêm `export function isActiveState(value: unknown, activeStates?: readonly string[]): boolean` theo D3 vào `widget-values.utils.ts`. Trong `binding-values.utils.ts` đổi `PREFERRED_BOUND_PROPERTIES` theo D4 và bỏ dòng `return Object.values(values)[0]` (trả `undefined`). `IndicatorWidget` dùng `isActiveState(value ?? config.active ?? config.state)` thay `Boolean(...)`.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/widget-values.utils.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/binding-values.utils.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/binding-values.utils.test.ts (thêm case; tạo nếu chưa có)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/widget-values.utils.test.ts (mới, test `isActiveState`)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/IndicatorWidget.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/IndicatorWidget.test.tsx (mới)
  Acceptance: `primaryBindingValue({color:'#ef4444'})` và `({visible:false})` → `undefined`; `({value:1,color:'x'})` → `1`; LED với `'off'|'0'|'false'|0|'stopped'|false|''` → `colorOff`/`#475569`; `'on'|'running'|'1'|'true'|true|5` → `colorOn`/`#22c55e`; TEXT chỉ bind `color` hiển thị `config.text`, không phải mã màu.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets && npm run validate && npm test`.

- [ ] 2. **S1-02 — `WidgetRenderer` effective config + bound `visible`/`disabled` (QW2, B1/B2).** Phụ thuộc task 1.
  Trong `WidgetRenderer.tsx`: giữ `if (widget.visible === false) return null` (thuộc tính tĩnh của widget); tính `boundValues` ngay sau đó; `effectiveConfig = { ...widget.config, ...boundValues }`; nếu `'visible' in boundValues && !isActiveState(boundValues.visible)`: `runtime` → `return null`, designer → bọc ngoài thêm class `opacity-40` + `data-bound-hidden="true"`. `disabled` bound → `effectiveConfig.disabled = isActiveState(boundValues.disabled)`; `actionEnabled` dùng `effectiveConfig.disabled !== true`. Frame style (`background`, `borderColor`, `borderStyle`, `borderWidth`, `radius`, `opacity`, `shadowSize`, `overflow`, `flipX/Y`) đọc từ `effectiveConfig`. `renderContent` truyền `widget: { ...widget, config: effectiveConfig }` (nhánh `text` của LinkedCodeWidget: `{ ...effectiveConfig, text, label: text }`). Không đổi `sameRender`. Không sửa từng renderer (đó là Sprint 2).
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/WidgetRenderer.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/WidgetRenderer.test.tsx
  Acceptance (test): TEXT bind `color` → chữ mang màu đó; BUTTON bind `disabled`=true + action WRITE_TAG → `<button disabled>` (nếu renderer có) và click KHÔNG gọi `onWriteTag`; `visible` bind false + `runtime` → container rỗng; `visible` bind false ở designer → có `data-bound-hidden` và `opacity-40`; TANK bind `value`=30 → mực 30%; bind `opacity`=0.5 → style `opacity: 0.5`; test cũ trong `WidgetRenderer.test.tsx`, `widget-styles.test.tsx`, `widget-fallbacks.test.tsx` vẫn pass.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets/components/WidgetRenderer.test.tsx && npm run validate && npm test`.

- [ ] 3. **S1-03 — Runtime không vẽ dữ liệu giả; ALARM gắn nhãn mẫu (QW3, B5).**
  `BarChartWidget.tsx` (~38) và `LineChartWidget.tsx` (~46): nhận prop `runtime`; khi `runtime` và chưa có giá trị/series thật → render `<div role="status">` với `t('widgets.noData')`, không có svg series (`rect`/`polyline`); designer giữ sample + `Badge` `t('widgets.sampleData')`; có value live → vẽ như cũ. `DataWidgets.tsx` (~51-65): `AlarmListWidget` runtime không có `config.rows` → empty state `t('widgets.alarmList.noSource')`; designer → sample rows + Badge "Dữ liệu mẫu"; `AlarmInfoWidget` hiện Badge "Dữ liệu mẫu" khi title/message đang dùng fallback (không cấu hình, không bind). Key i18n mới: `widgets.noData` ("Chưa có dữ liệu"/"No data"/"暂无数据"), `widgets.sampleData` ("Dữ liệu mẫu"/"Sample data"/"示例数据"), `widgets.alarmList.noSource` ("Chưa kết nối nguồn cảnh báo"/"No alarm source connected"/"未连接报警源") — kiểm tra trùng key hiện có trước khi thêm.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/BarChartWidget.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/LineChartWidget.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/DataWidgets.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/vi.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/en.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/zh.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/sample-data.test.tsx (mới)
  Acceptance: runtime CHART / REALTIME_TREND không value → thấy "Chưa có dữ liệu", không có series; designer → có sample + nhãn "Dữ liệu mẫu"; ALARM_LIST runtime không rows → không thấy "Lò nung nhiệt độ cao"; có value live → vẽ lịch sử như cũ.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets/components/sample-data.test.tsx && npm run validate && npm test`.

- [ ] 4. **S1-04 — `LiveDataStatusBadge` trong RuntimeShell (QW4, B6).** Độc lập task 1–3.
  Tạo component `RuntimeLiveStatus` (overlay `fixed left-2 top-2 z-50`, không đè `RuntimeSessionBar` ở `fixed right-2 top-2`) bọc `LiveDataStatusBadge` (props: `values`, `error`, `partialErrors`, `fetching`, `updatedAt` — xem `/Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/LiveDataStatusBadge.tsx`). Render trong `RuntimeShell.tsx` cạnh `RuntimeWidgetCanvas` (khối return ~dòng 300) khi `liveEnabled`, truyền `tagValues`, `tagValuesQuery.error`, `tagValuesQuery.data?.errors ?? []`, `tagValuesQuery.isFetching`, `tagValuesQuery.dataUpdatedAt` (giống `PreviewPage.tsx:125-131`). KHÔNG thêm `onStaleChange`/`data-live-stale` (D10 thuộc Sprint 2).
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/runtime/components/RuntimeLiveStatus.tsx (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/runtime/components/RuntimeLiveStatus.test.tsx (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/runtime/components/RuntimeShell.tsx
  Acceptance (test): có `error` → badge `role="status"` hiển thị thông điệp gián đoạn hiện có của `LiveDataStatusBadge`; reading quality `Bad` → thông điệp quality không tốt; không lỗi + có reading tốt → "Dữ liệu live" (dùng chuỗi i18n sẵn có của badge, không thêm key trùng).
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/runtime && npm run validate && npm test`.

- [ ] 5. **S1-05 — Sửa palette mặc định (QW5, B7, B10).**
  Trong `DEFAULT_PALETTE`: CHART `defaultConfig: { color: '#2563eb', chartType: 'bar' }`; thay item RADIO (dòng ~174) bằng RADIO_GROUP (260×48, `value:'auto'`, options Automatic/auto, Manual/manual như SELECT — key `widgets.defaults.RADIO_GROUP.options.*` đã có; icon `CircleDot`, label 'Radio Group'); CHECKBOX 160×40 `{ label: 'Option', value: false }`; SWITCH `value: false`. Đổi `widgets.defaults.CHECKBOX.label` thành "Tuỳ chọn" / "Option" / "选项" (vi hiện là 'Đã bật'). Xác nhận `localizeWidgetDefaults` dịch `label` của CHECKBOX. Type RADIO giữ trong `widget-registry.ts`/`widget.types.ts`/renderer (màn hình cũ). Không đụng auto-scale của commit `207baeb`. Không thêm CHECKBOX_GROUP vào palette.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/constants/palette.constants.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/vi.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/en.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/zh.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/constants/palette.constants.test.ts (mới)
  Acceptance (test): không item nào `type:'RADIO'`; có item RADIO_GROUP; CHART có `chartType:'bar'`; SWITCH/CHECKBOX `value === false`; CHECKBOX có `label`; mọi type trong `DEFAULT_PALETTE` thuộc hằng danh sách type có row DB active (lấy từ migration 003/007/012/016/018/026, ghi comment nguồn).
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/designer && npm run validate && npm test`.

- [ ] 6. **S1-06 — WidgetOperationPanel: bỏ role giả, select ngôn ngữ chết, nhãn sự kiện (QW7, B8, B9).**
  Xoá `DEFAULT_ROLES` và fallback; khi `useRuntimeRoles` trả rỗng → hiện thông báo `t('designer.operation.noRuntimeRoles')` + gợi ý tạo vai trò trong phần Runtime của dự án (KHÔNG link vì không có route), không render checkbox; đang loading → không hiện thông báo rỗng. Xoá cụm "Ngôn ngữ" (state cục bộ `selectedLanguage`, `useProjectLanguages`, `activeLangName`, JSX liên quan). Nhãn sự kiện mặc định → `t('designer.operation.noEvent')`; chỉ CLICK được hỗ trợ. Chuyển mọi chuỗi Việt hardcode trong file sang `t()` (key dưới `designer.operation.*`). Bỏ icon `GripVertical` trang trí. Không sửa `WidgetAccessSection.tsx`.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/WidgetOperationPanel.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/vi.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/en.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/zh.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/WidgetOperationPanel.test.tsx (mới; mock `@/features/runtime/hooks/useRuntimeAdmin`)
  Acceptance (test): roles rỗng → không có checkbox role, có thông báo; roles thật → checkbox theo role thật, bỏ tick gọi `onConfigChange` với id thật; không còn select ngôn ngữ; file không còn chuỗi hiển thị hardcode.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/designer/components/WidgetOperationPanel.test.tsx && npm run validate && npm test`.

- [ ] 7. **S1-07 — Migration 026: thêm RADIO, CHECKBOX_GROUP; dọn default_config (#8, B7, B12).** Độc lập FE.
  Tạo 2 file cùng logic theo cặp mẫu `/Users/finepro/Workspace/fine-designer/database/migrations/018_add_popup_widget.sql` ↔ `/Users/finepro/Workspace/fine-designer/designer-server/prisma/migrations/20261002000000_add_popup_widget/migration.sql` (bản SQL độc lập dùng `::jsonb`; bản Prisma theo style quote của file mẫu; cả hai `BEGIN; … COMMIT;`):
  1. `INSERT … ON CONFLICT (type) DO UPDATE SET … is_active = TRUE`:
     - `RADIO`: name 'Radio', category 'CONTROL', icon 'circle-dot', 160×40, default `{"label":"Option","value":false}`, property_schema `{"sections":["design","binding","actions"],"bindable":["value","disabled","visible"]}`, sort 95.
     - `CHECKBOX_GROUP`: 'Checkbox Group', 'CONTROL', 'list-checks', 260×48, default `{"value":[],"options":[{"label":"Option A","value":"a"},{"label":"Option B","value":"b"}]}`, bindable `value,options,disabled,visible`, sort 105.
     - KHÔNG thêm `OPC_UA_DASHBOARD` (xem Reconciliation).
  2. Dọn key: `UPDATE widget_definitions SET default_config = default_config - '<key>' WHERE type = …` cho TEXT `color`; ICON `icon`, `color`; TAG_TABLE `pageSize`; DATETIME `format`; REALTIME_TREND `refreshRateMs`; ALARM_LIST `showAcknowledged`. CHECKBOX: `default_config = '{"label":"Option","value":false}'`, `default_width = 160` (DB hiện là `{"label":"Enabled","value":true}`, 150×40 — migration 012). SWITCH không cần UPDATE (DB `{"label":"Switch"}` không có `value`). CHART: `default_config = jsonb_set(default_config, '{chartType}', '"bar"')` (DB hiện `"line"` — migration 003, lệch với renderer bar của palette). GIỮ `PUSH_BUTTON.confirm` (S2-04), `NUMERIC_INPUT.step` (S2-05b), `REALTIME_TREND.timeWindowSeconds` (S4-07). Trước khi viết, đọc migration 003/007/012/016 để xác nhận key thực có (bỏ UPDATE nào trỏ tới key không tồn tại — dù `-` vẫn an toàn).
  3. Không đụng bảng `widgets`. Cập nhật `database/README.md` (thêm dòng `psql -d fine_designer -f database/migrations/026_widget_catalog_radio_and_default_cleanup.sql` sau dòng 025, ~dòng 90) và `database/docs/database-schema.md` §2.8 (~dòng 212-224: `default_config` chỉ được merge ở `POST /widgets` và AI agent, không merge khi `PUT /screens/:id/design`).
  Files:
  - /Users/finepro/Workspace/fine-designer/database/migrations/026_widget_catalog_radio_and_default_cleanup.sql (mới)
  - /Users/finepro/Workspace/fine-designer/designer-server/prisma/migrations/20261010000000_widget_catalog_radio_and_default_cleanup/migration.sql (mới)
  - /Users/finepro/Workspace/fine-designer/database/README.md
  - /Users/finepro/Workspace/fine-designer/database/docs/database-schema.md
  Acceptance: `diff` 2 file chỉ khác quote/`::jsonb`; idempotent (chạy lại không lỗi, không nhân bản); KHÔNG apply vào DB nào — báo "chưa apply".
  Verify: `diff /Users/finepro/Workspace/fine-designer/database/migrations/026_widget_catalog_radio_and_default_cleanup.sql /Users/finepro/Workspace/fine-designer/designer-server/prisma/migrations/20261010000000_widget_catalog_radio_and_default_cleanup/migration.sql`; `cd /Users/finepro/Workspace/fine-designer/designer-server && pnpm exec prisma validate && pnpm build`.

- [ ] 8. **S1-08 — Server: ngừng merge `defaultConfig` khi lưu design; RADIO/CHECKBOX_GROUP vào legacy native types (#8).** Độc lập FE.
  `screens.service.ts:285-290`: `canonicalBase` chỉ còn `(!editingDefault && previous?.type === widget.type ? previousConfig : {})`, bỏ `...this.jsonObject(definition.defaultConfig)`; giữ check definition active (404) và fallback size; giữ logic localized. `widgets.service.ts` giữ nguyên (D5). `hmi-core/builtins.ts:509-518`: thêm `'RADIO','CHECKBOX_GROUP'` vào `LEGACY_NATIVE_TYPES` và `LEGACY_INPUT_TYPES`. Grep `designer-server/test/*.e2e-spec.ts` xem có assert merge default không; sửa nếu có.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-server/src/modules/screens/screens.service.ts
  - /Users/finepro/Workspace/fine-designer/designer-server/src/modules/screens/screens.service.spec.ts
  - /Users/finepro/Workspace/fine-designer/designer-server/src/hmi-core/builtins.ts
  - /Users/finepro/Workspace/fine-designer/designer-server/src/hmi-core/legacy-converter.spec.ts
  Acceptance (spec): mock definition `defaultConfig:{color:'#fff'}` (`screens.service.spec.ts:~185`) KHÔNG xuất hiện trong config của `createMany`; config FE gửi được lưu nguyên; config cũ vẫn giữ khi lưu ở ngôn ngữ không mặc định (test cũ pass); converter với widget RADIO và CHECKBOX_GROUP không có warning `UNKNOWN_TYPE`.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-server && pnpm test -- screens.service legacy-converter && pnpm exec eslint src/modules/screens/screens.service.ts src/hmi-core/builtins.ts && pnpm build`.

- [ ] 9. **S1-09 — FE vá đọc ICON SCADA bị tô `#f8fafc` do default rò.**
  Trong `scada-symbols.utils.ts` thêm hằng `LEGACY_SCADA_ICON_LEAKED_COLOR = '#f8fafc'` + helper (theo mẫu `LEGACY_DEFAULT_TEXT_COLOR` ở `/Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/text-style.utils.ts:57-75`); `IconWidget` trong `DashboardWidgets.tsx`: `iconSet==='scada'` và `config.color === '#f8fafc'` (không phân biệt hoa thường) → coi như không có `color` (màu gốc symbol). Giữ nguyên auto-scale của `207baeb`.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/scada-symbols.utils.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/DashboardWidgets.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/widget-fallbacks.test.tsx
  Acceptance (test): ICON scada `color:'#f8fafc'` render giống không có `color`; màu khác vẫn tô; ICON lucide `#f8fafc` vẫn tô.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets/components/widget-fallbacks.test.tsx && npm run validate && npm test`.

- [ ] 10. **S1-10 — Kiểm tra tích hợp Sprint 1.** Phụ thuộc task 1–9.
  Chạy đủ bộ kiểm tra hai package; soát key i18n mới đủ 3 locale (type-check bắt thiếu key ở en/zh); `git status --short` xác nhận chỉ các file trong plan bị đổi; đặt `done: true` cho S1-01..S1-10 trong `checklist.json`.
  Files: /Users/finepro/Workspace/fine-designer/.agents/tasks/widget-sprints/checklist.json
  Acceptance: mọi lệnh dưới pass; báo cáo ghi rõ migration 026 "chưa apply"; `pnpm test:e2e` ghi "chưa chạy" nếu không có DB local đã xác nhận.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npm run validate && npm test && npm run build`; `cd /Users/finepro/Workspace/fine-designer/designer-server && pnpm test && pnpm build`.

## 4. Ranh giới phạm vi — KHÔNG làm trong Sprint 1

- Sprint 2: adopt effective config trong từng renderer (S2-01/02), ghi tag từ control/binding WRITE-TWO_WAY (D6), momentary push button (D7), xác nhận ghi `WidgetWriteGuardProvider` (D8), giới hạn ghi min/max/step + server `writeLimits` (D9), chất lượng dữ liệu từng widget + `onStaleChange`/`data-live-stale` (D10).
- Sprint 3: variant/canonical type và gỡ INDICATOR/LINEAR_GAUGE/PUSH_BUTTON/… khỏi palette, ẩn ALARM_LIST/ALARM_INFO khỏi palette (D11, S3-01), state mapping (D12), preset thiết bị, smart binding mode, quick wins 8–12, thêm CHECKBOX_GROUP vào palette.
- Sprint 4: quy ước tên + `normalizeWidgetConfig` (D13), registry FE + manifest + migration 027 đồng bộ `property_schema` (D14), bộ đệm xu hướng client (S4-07), agent không đề xuất alarm (S4-08).
- Hoãn ngoài 4 sprint: alarm backend, historian (D15).
- Không migrate `widgets.config` đã lưu; không đổi `binding.property` đã lưu; không thêm cột vào bảng nào; không đổi `schema.prisma`.

## 5. Rủi ro đã biết

- Effective config có thể làm widget đang "vô tình đúng" đổi hiển thị khi binding phụ trước đây bị bỏ qua nay có tác dụng (ví dụ LED bind `color`) — hành vi mong muốn, có test hồi quy.
- Sau S1-08, client gọi `PUT /screens/:id/design` mà không gửi config đầy đủ sẽ không nhận default DB; trong repo chỉ FE dùng endpoint này (agent, `POST /widgets` vẫn merge).
- Migration 026 chỉ là file, chưa apply ở DB nào; trước khi apply, RADIO/CHECKBOX_GROUP vẫn 404 khi lưu trên DB thật.
