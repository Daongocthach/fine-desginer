# Kế hoạch 4 sprint cải thiện UX widget — FINE Designer

Nguồn yêu cầu: `.agents/tasks/widget-ux-review.md` (top-10, §2, §3, B1–B12, quick wins 1–12, §6), `.agents/tasks/widget-inventory.md`, `.agents/tasks/widget-properties-investigation.md`. Plan này dựa trên code đã đọc ở working tree hiện tại (đường dẫn/dòng ghi trong từng task). Checklist máy đọc: `.agents/tasks/widget-sprints/checklist.json` (cùng id task).

## 0. Quy tắc chung cho mọi task (bắt buộc)

- Làm trực tiếp trên `/Users/finepro/Workspace/fine-designer` (không worktree). Đầu mỗi sprint chạy `git status --short` và `git diff --stat` để ghi lại trạng thái; KHÔNG `git checkout/restore/stash/reset`, KHÔNG `git add/commit/push`. Nếu file cần sửa đã có thay đổi của người dùng: sửa chồng lên, giữ nguyên phần của họ.
- Không đọc/in `.env`. Không chạy `prisma migrate`, `prisma:deploy`, seed, reset DB. Migration chỉ tạo file → báo cáo cuối liệt kê "chưa apply".
- Không sửa `dist/`, `dist-runtime/`, `node_modules/`, `*.tsbuildinfo`, Prisma Client.
- Mọi chuỗi UI mới qua `t()` và thêm key vào CẢ `designer-web/src/i18n/locales/vi.ts`, `en.ts`, `zh.ts`. UI mới dùng shadcn/ui trong `designer-web/src/common/components/ui/` (Button, Badge, Select, AlertDialog, Dialog, Input, NumberInput, ColorInput, Switch, Checkbox…) + Tailwind token.
- Format: chỉ chạy `npx prettier --write <file đã sửa>` (FE) và `pnpm exec prettier --write <file>` (BE) trên file mình sửa; không chạy `npm run format`/`pnpm lint` toàn repo (có `--fix`). Lint BE kiểm bằng `pnpm exec eslint <file>` (không `--fix`).
- Lệnh kiểm tra chuẩn:
  - FE: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run <file test> && npm run validate && npm test` (thêm `npm run build` ở task cuối sprint).
  - BE: `cd /Users/finepro/Workspace/fine-designer/designer-server && pnpm test -- <pattern> && pnpm build` (thêm `pnpm test` đầy đủ ở task cuối sprint; `pnpm test:e2e` chỉ khi có DB local đã xác nhận, nếu không ghi "chưa chạy").
  - DB: review SQL thủ công (thứ tự, BEGIN/COMMIT, idempotent), không apply.
- Mỗi bug fix/behavior mới có test hồi quy cạnh code (Vitest + `renderWithProviders` từ `designer-web/src/test/render.tsx`; Jest spec cạnh service ở BE).
- Khi xong task: đặt `done: true` trong `checklist.json`.

## 1. Quyết định thiết kế (đã chốt, implementer không chọn lại)

D1. Effective config. `WidgetRenderer` tạo `effectiveConfig = { ...widget.config, ...boundValues }` (+ patch state mapping ở Sprint 3) và truyền `{ ...widget, config: effectiveConfig }` cho renderer. Lý do: hầu hết renderer đã đọc `config.<key>` nên gộp ở một chỗ sửa B1/B2 cho phần lớn widget mà không phải sửa từng renderer; prop `value`/`values` giữ nguyên để không phá renderer đang dùng.

D2. Bound `visible`/`disabled`. Ở runtime/preview (`runtime=true`), `visible` bound falsy → không render. Ở designer → vẫn render nhưng mờ (`opacity-40`, `data-bound-hidden`) để người thiết kế không "mất" widget. `disabled` bound truthy → khoá action + `config.disabled=true`.

D3. Truthiness chuẩn: hàm `isActiveState(value)` trong `widget-values.utils.ts`. Bật: `true`, số ≠ 0, chuỗi (không phân biệt hoa thường, trim) `1,true,on,running,open,active,yes,closed*`; Tắt: `false`, `0`, `null/undefined`, `'' ,0,false,off,stopped,closed,inactive,no,standby,normal`. (*`closed` chỉ là "bật" với CIRCUIT_BREAKER — xử lý bằng tham số `activeStates` theo type ở renderer thiết bị, mặc định `closed` = tắt.) Chuỗi lạ → tắt.

D4. `primaryBindingValue` chỉ lấy theo danh sách ưu tiên `['value','text','active','state','checked','running','open']`; không bao giờ lấy `Object.values()[0]`, không lấy `visible/disabled/color/opacity`.

D5. Không merge `widget_definitions.default_config` khi `PUT /screens/:id/design` (FE luôn gửi config đầy đủ từ palette). Giữ merge ở `POST /widgets` (`widgets.service.ts:67,139`) và trong designer-agent (`designer-agent.service.ts:915`) vì 2 luồng đó không có palette FE. Đồng thời migration 026 dọn key rò/chết trong DB để agent/API cũng nhận default đúng. Không viết migration sửa `widgets.config` đã lưu (không phân biệt được key rò với giá trị người dùng chủ động đặt); chỉ vá đọc cho trường hợp chắc chắn là rò (ICON SCADA `color:'#f8fafc'`).

D6. Ghi tag từ control: chỉ khi widget có binding `WRITE`/`TWO_WAY` trên property `value` (property ghi được theo type) và `runtime=true` và có `onWriteTag`. Giá trị ghi đi qua phép nghịch đảo transform tuyến tính (multiplier/scale/offset); binding có `rules` hoặc `format` → coi là không ghi được (inspector cảnh báo). Kiểu giá trị theo giá trị tag hiện tại (tag đang là number → bool được ghi `1/0`; option số dạng chuỗi → `Number`). Nếu widget vừa có binding ghi vừa có CLICK `WRITE_TAG` trên CÙNG tag → bỏ action CLICK để không ghi 2 lần.

D7. Momentary push button dùng binding ghi (`WRITE`/`TWO_WAY`) trên `value` + `config.behavior='momentary'`, ghi `pressValue` (mặc định `true`/`1`) khi pointerdown và `releaseValue` (mặc định `false`/`0`) khi pointerup/pointercancel/pointerleave/blur. Lý do: server đã coi binding ghi là "tag được ghi" (`hmi-core/document.ts:476-478`, `collectReferences`), nên không cần thêm action mode mới vào validator `document.ts:437`, `legacy-converter.ts:142-145`, `binding.ts:145`.

D8. Xác nhận ghi dùng key `confirm` (bool) + `confirmMessage` (chuỗi người dùng) trên config widget — trùng key `PUSH_BUTTON.confirm` đã có trong DB nên key chết thành key sống. Dialog là shadcn `AlertDialog` do một provider `WidgetWriteGuardProvider` (mount ở `RuntimeShell` và `PreviewPage`) hiển thị.

D9. Giới hạn ghi: khai báo trên widget (`min`/`max`/`step` của NUMERIC_INPUT, SLIDER, ROCKER_BUTTON; `min`/`max` trong config action `WRITE_TAG` mode `increment`). FE chặn/clamp. Server: runtime write kiểm tra `writeLimits` suy ra từ các widget trong release mà role nhìn thấy (hợp các khoảng; một widget ghi tag đó mà không khai báo giới hạn → phía đó không giới hạn). Không thêm cột vào `tags` (không đụng schema Prisma ở Sprint 2).

D10. Chất lượng dữ liệu từng widget: `bad` (có tag bound quality không bắt đầu bằng `GOOD`) → viền dashed amber + icon cảnh báo nhỏ + text sr-only; `noValue` (tag bound chưa có trong snapshot) → mờ 50% + `title`. `stale` xử lý toàn màn hình: `LiveDataStatusBadge` báo `onStaleChange`, shell đặt `data-live-stale` trên container canvas, widget mờ qua class `group-data-[live-stale=true]:opacity-60`. Chỉ áp dụng khi `runtime=true`.

D11. Variant thay vì đổi type. Palette KHÔNG còn chèn INDICATOR, LINEAR_GAUGE, PUSH_BUTTON, TOGGLE_BUTTON, ROCKER_BUTTON, RADIO, GROUP, IMAGE_CHANGER; widget canonical có variant: LED `appearance: dot|badge`, PROGRESS_BAR `showScale`, NUMERIC_INPUT `showStepper`, BUTTON `behavior: click|momentary|toggle`. Type cũ giữ nguyên trong DB/registry/renderer → màn hình cũ và release đã publish hiển thị y như trước. Inspector của type cũ có nút "Chuyển sang <canonical>" (đổi type + map config, do người dùng chủ động). Lý do: không đổi type ngầm nên không đụng release đã publish, AI agent, `LEGACY_NATIVE_TYPES`.

D12. State mapping lưu ở `widget.config.stateMapping = { source?: string, rules: [{ op, value, output }], fallback?: output }`, `output = { color?, text?, icon?, blink?, hidden? }`. Resolver chạy trong `WidgetRenderer` sau bound values, sinh key chuẩn `stateColor`, `stateText`, `stateIcon`, `stateBlink` (+ `hidden` → ẩn như D2). Renderer hỗ trợ: TEXT, LED/INDICATOR, thiết bị công nghiệp, ICON, PANEL (nền), BUTTON, NUMERIC_VALUE. Tái dùng `BindingRuleOperator`/`matchesRule` sẵn có trong `binding-values.utils.ts`.

D13. Quy ước tên (§3.1) — chốt có điều chỉnh: màu chính giữ `color` (đã chuẩn ở PROGRESS_BAR, GAUGE, LINEAR_GAUGE, CHART, TREND, ICON, SLIDER, PIPE và DB `bindable`) thay vì `accentColor`; màu trạng thái `activeColor`/`inactiveColor`. Alias đọc: `checkedColor→activeColor`, `uncheckedColor→inactiveColor`, `dotColor→checkColor`, `colorOn→activeColor`, `colorOff→inactiveColor` (LED/INDICATOR), `runningColor→activeColor`, `stoppedColor→inactiveColor` (thiết bị), `fillColor→color` (TANK). `normalizeWidgetConfig` idempotent, chạy khi nạp widget vào designer store và trong `WidgetRenderer` (cho release cũ); inspector chỉ ghi tên chuẩn; lần lưu kế tiếp bỏ key alias. KHÔNG đổi `binding.property` đã lưu (bound value được normalize trong effective config). `boxSize/size→controlSize` KHÔNG làm (khác kiểu số/enum, lợi ích thấp).

D14. Registry FE là nguồn sự thật (Sprint 4): `designer-web/src/features/widgets/definitions/`. DB `property_schema` được đồng bộ bằng migration 027 từ manifest `database/catalog/widget-catalog.json`; test FE so registry ⇔ manifest, spec BE so `LEGACY_NATIVE_TYPES` ⇔ manifest, e2e BE so DB thật ⇔ manifest. `bindablePropertiesOf` bỏ nhánh đọc `definition.propertySchema` (backend không trả field này, `screens.service.ts:31-33`).

D15. Alarm backend và historian API: **HOÃN** (không làm trong 4 sprint). Lý do: backend không có module alarm (`designer-server/src/modules` không có), không có lưu trữ lịch sử tag (chỉ store trong bộ nhớ `tag-value-store.service.ts`), làm đúng cần định nghĩa ngưỡng trên tag, engine đánh giá, trạng thái active/ack có lưu DB, phân quyền ack, API runtime + socket và migration — đây là một dự án riêng, không phải UX widget. Bản thay thế tối thiểu nằm trong plan: S1-03 (runtime không hiện dữ liệu giả, ALARM gắn nhãn "Dữ liệu mẫu"), S3-01 (ẩn ALARM_LIST/ALARM_INFO khỏi palette, type vẫn load được), S4-07 (bộ đệm xu hướng phía client trong phiên — KHÔNG phải historian), S4-08 (AI agent không tự đề xuất widget alarm). Điều kiện mở lại: có yêu cầu nghiệp vụ về nguồn alarm (OPC UA A&C hay ngưỡng tự định nghĩa) và chính sách lưu trữ lịch sử.

D16. Không tái cấu trúc workflow: các loop sprint1..sprint4 hiện có chạy theo plan này (công việc phụ thuộc tuần tự giữa sprint, không tách được feature độc lập song song).

## Sprint 1 — Làm cho đúng (quick wins 1–5, 7 + cải tiến #8)

Mục tiêu: không còn "cấu hình mà không có tác dụng" hay "dữ liệu giả" ở runtime; RADIO không còn lỗi 404; DB thôi rò default.

- [ ] **S1-01. `primaryBindingValue` + truthiness LED (QW1, B3).**
  Áp dụng D3/D4: thêm `isActiveState(value, activeStates?)` vào `widget-values.utils.ts`; sửa `PREFERRED_BOUND_PROPERTIES` và bỏ fallback `Object.values(values)[0]` (`binding-values.utils.ts:136-144`); `IndicatorWidget` dùng `isActiveState(value ?? config.active ?? config.state)` thay cho `Boolean(...)` (`IndicatorWidget.tsx:7`).
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/widget-values.utils.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/binding-values.utils.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/binding-values.utils.test.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/IndicatorWidget.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/IndicatorWidget.test.tsx (mới)
  Acceptance: `primaryBindingValue({color:'#ef4444'})` và `({visible:false})` trả `undefined`; `({value:1,color:'x'})` trả `1`; LED với value `'off'|'0'|'false'|0|'stopped'|false` → màu tắt, `'on'|'running'|'1'|'true'|true|5` → màu bật; TEXT chỉ bind `color` hiển thị `config.text` chứ không phải mã màu.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets && npm run validate && npm test`.

- [ ] **S1-02. `WidgetRenderer` gộp bound values vào effective config, tôn trọng `visible`/`disabled` bound (QW2, B1/B2).** Phụ thuộc S1-01.
  Áp dụng D1/D2 trong `WidgetRenderer.tsx:53-117`: tính `boundValues` trước check visible; `effectiveConfig = {...widget.config, ...boundValues}`; frame style (background/borderColor/opacity/radius…) đọc từ `effectiveConfig`; `actionEnabled` dùng `effectiveConfig.disabled` (qua `isActiveState`); `renderContent` truyền `widget` với `config: effectiveConfig` (giữ nhánh `text` của LinkedCodeWidget). Giữ `sameRender` memo không đổi.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/WidgetRenderer.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/WidgetRenderer.test.tsx
  Acceptance (test): TEXT bind `color` → chữ có màu đó; BUTTON bind `disabled`=true → `<button disabled>` và click không gọi `onWriteTag` dù có action WRITE_TAG; `visible` bind false + `runtime` → không render gì; `visible` bind false ở designer → render có `data-bound-hidden` và `opacity-40`; TANK bind `value`=30 → cột nước cao 30%; bind `opacity`=0.5 → style opacity 0.5.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets/components/WidgetRenderer.test.tsx && npm run validate && npm test`.

- [ ] **S1-03. Không vẽ sample ở runtime cho Chart/Trend; ALARM gắn nhãn mẫu (QW3, B5).**
  `BarChartWidget.tsx:38` và `LineChartWidget.tsx:46`: khi `runtime` và chưa có giá trị → hiện trạng thái rỗng `role="status"` "Chưa có dữ liệu" (không svg series); designer giữ sample + `Badge` "Dữ liệu mẫu". `AlarmListWidget` (`DataWidgets.tsx:51-65`): runtime không có `config.rows` → empty state "Chưa kết nối nguồn cảnh báo"; designer → sample rows + Badge "Dữ liệu mẫu". `AlarmInfoWidget`: Badge "Dữ liệu mẫu" khi title/message đang dùng fallback (không cấu hình, không bind).
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/BarChartWidget.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/LineChartWidget.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/DataWidgets.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/vi.ts, en.ts, zh.ts (key mới `widgets.noData`, `widgets.sampleData`, `widgets.alarmList.noSource`)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/sample-data.test.tsx (mới)
  Acceptance: test runtime CHART/REALTIME_TREND không có value → thấy "Chưa có dữ liệu", không có `polyline/rect` series; designer → có sample và nhãn mẫu; ALARM_LIST runtime không rows → không thấy "Lò nung nhiệt độ cao"; có value live → vẽ lịch sử như cũ.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets/components/sample-data.test.tsx && npm run validate && npm test`.

- [ ] **S1-04. `LiveDataStatusBadge` trong RuntimeShell (QW4, B6).**
  Tạo `RuntimeLiveStatus` (overlay `fixed left-2 top-2 z-50`, không đè `RuntimeSessionBar` đang ở `fixed right-2 top-2`) bọc `LiveDataStatusBadge`; render trong `RuntimeShell.tsx` cạnh canvas (khoảng dòng 300) khi `liveEnabled`, truyền `tagValues`, `tagValuesQuery.error`, `tagValuesQuery.data?.errors ?? []`, `tagValuesQuery.isFetching`, `tagValuesQuery.dataUpdatedAt`.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/runtime/components/RuntimeLiveStatus.tsx (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/runtime/components/RuntimeLiveStatus.test.tsx (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/runtime/components/RuntimeShell.tsx
  Acceptance: test: có `error` → badge "Dữ liệu gián đoạn" `role="status"`; có reading quality `Bad` → "Quality không tốt"; không có lỗi + có reading → "Dữ liệu live".
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/runtime && npm run validate && npm test`.

- [ ] **S1-05. Sửa palette mặc định (QW5, B7, B10).**
  Trong `DEFAULT_PALETTE` (`palette.constants.ts:75-228`): CHART thêm `chartType:'bar'`; thay item RADIO bằng RADIO_GROUP (260×48, `value:'auto'`, options Automatic/Manual — đã có key `widgets.defaults.RADIO_GROUP.options.*`); CHECKBOX 160×40 `{label:'Option', value:false}`; SWITCH `value:false`. Đổi text key `widgets.defaults.CHECKBOX.label` thành "Tuỳ chọn"/"Option"/"选项". Type RADIO vẫn còn trong registry (màn hình cũ).
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/constants/palette.constants.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/vi.ts, en.ts, zh.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/constants/palette.constants.test.ts (mới)
  Acceptance: test: không item nào có `type:'RADIO'`; CHART có `chartType:'bar'`; SWITCH/CHECKBOX `value === false`; CHECKBOX có `label`; mọi type trong `DEFAULT_PALETTE` thuộc danh sách type có row DB active (hằng trong test, lấy từ migration 003/007/012/016/018/026, có comment nguồn).
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/designer && npm run validate && npm test`.

- [ ] **S1-06. WidgetOperationPanel: bỏ `DEFAULT_ROLES` giả và select Ngôn ngữ chết (QW7, B8, B9) + i18n file này.**
  Xoá `DEFAULT_ROLES` (`WidgetOperationPanel.tsx:29-33,66`); khi `useRuntimeRoles` rỗng → hiện thông báo "Dự án chưa có vai trò runtime" + hướng dẫn tạo ở phần Runtime của cài đặt dự án (chỉ thêm link nếu `paths` trong `src/constants/routes.ts` có route tương ứng; không tạo route mới), không render checkbox. Xoá cụm "Ngôn ngữ" (state cục bộ, `useProjectLanguages`, `:61-62,109-130`). Nhãn sự kiện mặc định `:74` → `t('designer.operation.noEvent')`. Chuyển toàn bộ chuỗi Việt hardcode trong file ("Gán dữ liệu", "Sự kiện", "Quyền truy cập", "Mọi role", comment không tính) sang `t()`. Bỏ icon `GripVertical` trang trí trên nút không kéo được. Kiểm tra `WidgetAccessSection.tsx` có dùng role giả không — nếu có, sửa cùng cách.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/WidgetOperationPanel.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/WidgetAccessSection.tsx (nếu bị ảnh hưởng)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/vi.ts, en.ts, zh.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/WidgetOperationPanel.test.tsx (mới; mock `@/features/runtime/hooks/useRuntimeAdmin`)
  Acceptance: roles rỗng → không có checkbox role, có thông báo; roles có dữ liệu → checkbox theo role thật, bỏ tick gọi `onConfigChange` với id thật; không còn select ngôn ngữ; test chạy ở locale `vi` và không còn chuỗi hardcode (grep thủ công file).
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/designer/components/WidgetOperationPanel.test.tsx && npm run validate && npm test`.

- [ ] **S1-07. Migration 026: thêm RADIO, CHECKBOX_GROUP; dọn default_config rò/chết (#8, B7, B12).**
  Tạo 2 file cùng nội dung logic (định dạng theo cặp mẫu `database/migrations/018_add_popup_widget.sql` ↔ `designer-server/prisma/migrations/20261002000000_add_popup_widget/migration.sql`: SQL độc lập dùng `::jsonb`, bản Prisma quote identifier; cả hai có `BEGIN; … COMMIT;`):
  1. `INSERT … ON CONFLICT (type) DO UPDATE … is_active = TRUE` cho `RADIO` (name 'Radio', category 'CONTROL', icon 'circle-dot', 160×40, `{"label":"Option","value":false}`, `{"sections":["design","binding","actions"],"bindable":["value","disabled","visible"]}`, sort 95) và `CHECKBOX_GROUP` ('Checkbox Group', 'CONTROL', 'list-checks', 260×48, `{"value":[],"options":[{"label":"Option A","value":"a"},{"label":"Option B","value":"b"}]}`, bindable `value,options,disabled,visible`, sort 105).
  2. `UPDATE widget_definitions SET default_config = default_config - '<key>'` cho: TEXT `color`; ICON `icon`,`color`; TAG_TABLE `pageSize`; DATETIME `format`; REALTIME_TREND `refreshRateMs`; ALARM_LIST `showAcknowledged`. CHECKBOX `default_config = '{"label":"Option","value":false}'`, `default_width = 160`. CHART `default_config = jsonb_set(default_config, '{chartType}', '"bar"')`. GIỮ `PUSH_BUTTON.confirm` (dùng ở S2-04), `NUMERIC_INPUT.step` (S2-05b), `REALTIME_TREND.timeWindowSeconds` (S4-07).
  3. Cập nhật `database/README.md` (thêm dòng `psql … 026_…sql` theo thứ tự) và `database/docs/database-schema.md` §2.8 (ghi chú: `default_config` chỉ được merge ở `POST /widgets` và AI agent, không merge khi `PUT /screens/:id/design`).
  Files:
  - /Users/finepro/Workspace/fine-designer/database/migrations/026_widget_catalog_radio_and_default_cleanup.sql (mới)
  - /Users/finepro/Workspace/fine-designer/designer-server/prisma/migrations/20261010000000_widget_catalog_radio_and_default_cleanup/migration.sql (mới)
  - /Users/finepro/Workspace/fine-designer/database/README.md
  - /Users/finepro/Workspace/fine-designer/database/docs/database-schema.md
  Acceptance: 2 file khác nhau chỉ ở quote/`::jsonb`; chạy lại nhiều lần không lỗi (idempotent); không đụng bảng `widgets`. KHÔNG apply.
  Verify: `diff` 2 file để soát; `cd /Users/finepro/Workspace/fine-designer/designer-server && pnpm exec prisma validate && pnpm build` (schema.prisma không đổi, chỉ kiểm migration folder hợp lệ về tên). Báo cáo "chưa apply".

- [ ] **S1-08. Server: ngừng merge `defaultConfig` trong `saveDesign`; bổ sung RADIO/CHECKBOX_GROUP vào legacy native types (#8).** Độc lập với FE.
  `screens.service.ts:284-292`: `canonicalBase` chỉ còn `previousConfig` (giữ điều kiện `!editingDefault && previous?.type === widget.type` và logic localized), bỏ `...definition.defaultConfig`; validate type active và fallback size giữ nguyên. `hmi-core/builtins.ts:509-517`: thêm `'RADIO','CHECKBOX_GROUP'` vào `LEGACY_NATIVE_TYPES` và `LEGACY_INPUT_TYPES` để converter không báo UNKNOWN_TYPE và giữ event `change`.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-server/src/modules/screens/screens.service.ts
  - /Users/finepro/Workspace/fine-designer/designer-server/src/modules/screens/screens.service.spec.ts
  - /Users/finepro/Workspace/fine-designer/designer-server/src/hmi-core/builtins.ts
  - /Users/finepro/Workspace/fine-designer/designer-server/src/hmi-core/legacy-converter.spec.ts
  Acceptance: spec: definition `defaultConfig:{color:'#fff'}` (mock sẵn ở `screens.service.spec.ts:185`) KHÔNG xuất hiện trong `createMany` config; config FE gửi được lưu nguyên; config cũ vẫn được giữ khi lưu ở ngôn ngữ không mặc định (test hiện có vẫn pass); converter với widget RADIO không có warning `UNKNOWN_TYPE`. Grep e2e `test/*.e2e-spec.ts` xem có assert merge default không, sửa nếu có.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-server && pnpm test -- screens.service legacy-converter && pnpm build`.

- [ ] **S1-09. FE vá đọc ICON SCADA bị tô `#f8fafc` từ default rò.**
  Trong `IconWidget` (`DashboardWidgets.tsx`): `iconSet==='scada'` và `config.color === '#f8fafc'` → coi như không tô (dùng màu gốc symbol), theo mẫu `LEGACY_DEFAULT_TEXT_COLOR` ở `text-style.utils.ts:57-75`; hằng đặt trong file utils, không trong component.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/DashboardWidgets.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/scada-symbols.utils.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/widget-fallbacks.test.tsx
  Acceptance: test: ICON scada với `color:'#f8fafc'` render giống không có `color`; màu khác vẫn tô.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets/components/widget-fallbacks.test.tsx && npm run validate && npm test`.

- [ ] **S1-10. Kiểm tra tích hợp Sprint 1.** Phụ thuộc S1-01..S1-09.
  Chạy đủ bộ kiểm tra hai package; soát thủ công chuỗi i18n mới đủ 3 locale; cập nhật `checklist.json`.
  Files: /Users/finepro/Workspace/fine-designer/.agents/tasks/widget-sprints/checklist.json
  Acceptance: tất cả lệnh dưới pass; ghi rõ migration 026 "chưa apply".
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npm run validate && npm test && npm run build`; `cd /Users/finepro/Workspace/fine-designer/designer-server && pnpm test && pnpm build`.

## Sprint 2 — Làm cho dùng được (#1 hoàn chỉnh, #3, #4, #5)

Mục tiêu: mọi widget phản ứng với tag; control ghi tag thật, an toàn (xác nhận, giới hạn, pending/rollback); người vận hành thấy dữ liệu xấu/thiếu trên từng widget.

- [ ] **S2-01. Renderer hiển thị đọc effective config/bound value — thiết bị, TANK, LED, gauge (#1, B2, B11 một phần).** Phụ thuộc S1-01, S1-02.
  - `IndustrialWidget` (`IndustrialWidgets.tsx:20-60`): `running = isActiveState(value ?? config.running ?? config.open ?? config.closed ?? config.state, activeStatesOf(type))` (VALVE: `open`; CIRCUIT_BREAKER: `closed`; còn lại `running/on`); `alarm = isActiveState(config.alarm ?? config.trip)` hoặc state ∈ `alarm,fault,trip,error`; badge: state là chuỗi → nhãn dịch như cũ, còn lại → `widgets.states.running|stopped|alarm`; badge tối thiểu `text-[11px]`.
  - `TankWidget` (`:62-90`): giá trị = `value ?? config.value`; scale theo `min`/`max` (mặc định 0/100, max>min); hiện `label`; màu `config.color ?? config.fillColor`; hiển thị số theo `decimals`.
  - `IndicatorWidget`: `config.color` (bind hoặc đặt tay) ghi đè màu hiện tại.
  - `LinearGaugeWidget` (`DashboardWidgets.tsx`) đọc `trackColor`; `GaugeWidget.tsx:12` đọc `textColor` và làm tròn theo `decimals`.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/IndustrialWidgets.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/IndicatorWidget.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/DashboardWidgets.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/GaugeWidget.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/vi.ts, en.ts, zh.ts (nếu thêm `widgets.states.alarm`)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/widget-bound-values.test.tsx (mới)
  Acceptance (render qua `WidgetRenderer` với `values` snapshot): MOTOR bind `state`=1 → màu running, `0` → stopped; bind `alarm`=true → màu alarm; VALVE `'open'` → active; TANK min 0 max 200 value 50 → 25%; TANK có label hiển thị; LED bind `color` → chấm có màu đó; LINEAR_GAUGE `trackColor` áp vào track.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets/components/widget-bound-values.test.tsx && npm run validate && npm test`.

- [ ] **S2-02. Renderer control đọc giá trị bound — TOGGLE_BUTTON, SLIDER, SWITCH, CHECKBOX, RADIO, BUTTON (#1).** Phụ thuộc S2-01.
  `ToggleButtonWidget` (`ControlWidgets.tsx:378`) nhận `value`, `active = isActiveState(value ?? config.value ?? config.state)`; `SliderWidget` (`:447`) dùng `value ?? config.value`, vẽ `label` và nhãn min/max; `SwitchWidget`/`CheckboxWidget`/`RadioWidget` dùng `isActiveState` (hiện chỉ `=== true`, `:258,124`); BUTTON xác nhận đọc `config.disabled`/`text` từ effective config (đã có nhờ S1-02, thêm test).
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/ControlWidgets.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/ButtonWidget.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/widget-bound-values.test.tsx
  Acceptance: TOGGLE bind `value`=1 → hiển thị textOn; SLIDER bind 70 → input range value 70 và có label; CHECKBOX bind 1 → checked; BUTTON bind `text` → nhãn đổi.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets/components && npm run validate && npm test`.

- [ ] **S2-03. Hạ tầng ghi: `onWriteTag` trả Promise, util binding ghi (#3 nền).** Phụ thuộc S1-02.
  - `binding-write.utils.ts` (mới): `writablePropertyOf(type)` (mặc định `value`), `findWriteBinding(widget, property)` (WRITE/TWO_WAY, có tagId), `toTagWriteValue(binding, uiValue, currentTagValue)` theo D6 (nghịch đảo multiplier/scale/offset; bool↔number theo kiểu hiện tại; trả `undefined` nếu có `rules`/`format`), `isBindingWritable(binding)`.
  - Đổi kiểu `onWriteTag` thành `(tagId, value) => Promise<boolean>` ở `WidgetRenderer.tsx:35`, `RuntimeWidgetCanvas.tsx:20`, `RuntimePopupDialog.tsx` (truyền writer xuống canvas popup nếu chưa), `RuntimeShell.tsx:241`, `PreviewPage.tsx:66`. `useRuntimeTagWriter` (`useRuntimeData.ts:115-139`) và `useTagWriter` (`features/tags/hooks/useTagWriter.ts`) dùng `mutateAsync`, giữ toast, resolve `true`/`false` (không throw ra UI).
  - Thêm vào `WidgetComponentProps` (`widget-component.types.ts`): `onValueChange?: (value: unknown) => Promise<boolean>`, `writePending?: boolean`. `WidgetRenderer` chỉ truyền `onValueChange` khi `runtime && onWriteTag && findWriteBinding(...) && !disabled`; bỏ CLICK WRITE_TAG trùng tag (D6).
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/binding-write.utils.ts (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/binding-write.utils.test.ts (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/types/widget-component.types.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/WidgetRenderer.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/RuntimeWidgetCanvas.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/screens/components/RuntimePopupDialog.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/runtime/hooks/useRuntimeData.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/tags/hooks/useTagWriter.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/runtime/components/RuntimeShell.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/pages/PreviewPage.tsx
  Acceptance: unit test `toTagWriteValue` (scale 10 + offset 2: UI 52 → tag 5; tag number + UI true → 1; rules → undefined); test hook writer resolve false khi service lỗi và vẫn toast; click action WRITE_TAG cũ vẫn chạy như trước (test hiện có pass).
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets src/features/runtime src/features/tags && npm run validate && npm test`.

- [ ] **S2-04. An toàn khi ghi: xác nhận, giới hạn, pending/rollback (#4).** Phụ thuộc S2-03.
  - `WidgetWriteGuardProvider` + hook `useWidgetWriteGuard()` (context ở file `.utils`/`.context.ts` riêng để thoả `react-refresh/only-export-components`): `requestWrite({ widget, tagId, value, label })` → nếu `config.confirm === true` mở shadcn `AlertDialog` (`common/components/ui/alert-dialog.tsx`) với `config.confirmMessage` hoặc `t('widgets.write.confirmDefault', { value, name })`; trả Promise<boolean>. Mount provider trong `RuntimeShell` và `PreviewPage`; không có provider → ghi thẳng (designer).
  - Giới hạn: `clampWriteValue(config, value)` dùng `min`/`max`/`step`; giá trị ngoài khoảng ở NUMERIC_INPUT → không ghi, báo lỗi inline (S2-05b). `writeTagActionValue` (`widget-actions.utils.ts:33-37`) đọc `config.min/max` của action increment → clamp, đã ở biên → `undefined`.
  - Pending/rollback: `WidgetRenderer` giữ `pendingValue` (useState) trong lúc chờ → truyền làm `value` + `writePending`; Promise `false` → xoá pending (về giá trị tag). Control hiển thị `aria-busy` + mờ nhẹ khi pending.
  - Inspector: toggle "Yêu cầu xác nhận" + ô nội dung cho BUTTON/PUSH_BUTTON/SWITCH/TOGGLE_BUTTON/CHECKBOX/RADIO_GROUP/SELECT/NUMERIC_INPUT/SLIDER (`WidgetDesignPanel.tsx` cho type contextual, `WidgetPropertyPanel.tsx` LegacyDesignPanel cho TOGGLE/SLIDER); `min/max/step` cho NUMERIC_INPUT (`WidgetDesignPanel.tsx:660-675`) và SLIDER; `min/max` cho mode increment trong `WidgetActionsPanel.tsx`.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/WidgetWriteGuardProvider.tsx (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/hooks/useWidgetWriteGuard.ts (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/widget-actions.utils.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/binding-write.utils.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/WidgetRenderer.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/runtime/components/RuntimeShell.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/pages/PreviewPage.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/inspector/WidgetDesignPanel.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/WidgetPropertyPanel.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/WidgetActionsPanel.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/vi.ts, en.ts, zh.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/WidgetWriteGuardProvider.test.tsx (mới), /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/widget-actions.utils.test.ts (mới)
  Acceptance: `confirm:true` → dialog hiện, Huỷ → không gọi `onWriteTag`, Đồng ý → gọi đúng 1 lần; increment max 10 tại 10 → không ghi; ghi lỗi → giá trị hiển thị quay về giá trị tag.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets src/features/designer && npm run validate && npm test`.

- [ ] **S2-05a. Control bool/lựa chọn ghi tag: SWITCH, CHECKBOX, TOGGLE_BUTTON, RADIO_GROUP/RADIO có options, SELECT (#3, B4).** Phụ thuộc S2-03, S2-04.
  Khi có `onValueChange`: SWITCH/CHECKBOX/TOGGLE click/Space → ghi giá trị ngược (`!isActiveState(current)`); RADIO_GROUP chọn option → ghi value option; SELECT ở runtime dùng shadcn `Select` (`common/components/ui/select.tsx`), ở designer giữ `<div>` tĩnh (không cướp drag canvas). A11y: `role="switch"`/`aria-checked`, `role="checkbox"`, `role="radiogroup"`/`radio`, focus ring, accessible name từ label. Vùng chạm tối thiểu 44×44 ở runtime (padding, không đổi kích thước widget). Không có `onValueChange` → hành vi như cũ (chỉ hiển thị).
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/ControlWidgets.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/runtime-controls.test.tsx (mới)
  Acceptance: SWITCH TWO_WAY tag bool false → click gọi `onWriteTag(tagId, true)`; tag số 0 → ghi 1; RADIO_GROUP chọn "manual" → ghi `'manual'`; SELECT runtime mở được danh sách bằng bàn phím và ghi; binding READ → click không ghi; designer (`runtime=false`) → không ghi.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets/components/runtime-controls.test.tsx && npm run validate && npm test`.

- [ ] **S2-05b. Control số/chữ ghi tag: NUMERIC_INPUT, TEXT_INPUT, SLIDER, ROCKER_BUTTON, BUTTON momentary (#3, #4).** Phụ thuộc S2-05a.
  NUMERIC_INPUT runtime: bỏ `readOnly` (`ControlWidgets.tsx:425`), `inputMode="decimal"`, Enter → validate min/max (lỗi inline `role="alert"`), ghi; Esc/blur → huỷ về giá trị tag; hiển thị "đang chờ ghi". TEXT_INPUT (`:40`): Enter ghi, Esc huỷ, tôn trọng `maxLength`. SLIDER (`:461`): kéo cập nhật hiển thị cục bộ, ghi khi `pointerup`/`keyup`/`change` kết thúc (không ghi liên tục). ROCKER_BUTTON: nút −/+ là `Button`, ghi `value ± step` có clamp. ButtonWidget `behavior:'momentary'` (D7) ghi `pressValue`/`releaseValue` trên pointerdown/up/cancel/leave + phím Space giữ/nhả.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/ControlWidgets.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/ButtonWidget.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/inspector/WidgetDesignPanel.tsx (field `behavior`, `pressValue`, `releaseValue` cho BUTTON/PUSH_BUTTON)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/vi.ts, en.ts, zh.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/runtime-controls.test.tsx
  Acceptance: NUMERIC_INPUT nhập 150 khi max 100 + Enter → không ghi, có alert; nhập 42 + Enter → ghi 42; Esc → không ghi; SLIDER `change` nhiều lần rồi `pointerup` → ghi đúng 1 lần; momentary → pointerdown ghi true, pointerup ghi false.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets/components/runtime-controls.test.tsx && npm run validate && npm test`.

- [ ] **S2-06. Inspector cảnh báo chế độ ghi không hợp lệ.** Phụ thuộc S2-03.
  Trong `DataBindingPanel.tsx` (menu "Chế độ") và `InlineTagBinding.tsx`: disable WRITE/TWO_WAY khi property không nằm trong `writablePropertyOf(type)` hoặc tag `access` là `READ`; binding ghi có `rules`/`format` → hint "Giá trị ghi không dùng được với quy tắc ánh xạ". Chuỗi qua i18n.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/DataBindingPanel.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/inspector/InlineTagBinding.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/vi.ts, en.ts, zh.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/DataBindingPanel.test.tsx
  Acceptance: TEXT property `text` → mục WRITE/TWO_WAY bị disabled; SWITCH `value` + tag READ_WRITE → chọn được.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/designer/components/DataBindingPanel.test.tsx && npm run validate && npm test`.

- [ ] **S2-07. Server: kiểm quyền + giới hạn ghi runtime (#3, #4).** Độc lập FE; làm song song được với S2-03..06 về logic.
  - Thêm `write-limits.ts` (module runtime): `collectWriteLimits(widgets: LegacyWidget[]): Map<tagId,{min?,max?}>` theo D9 (binding WRITE/TWO_WAY trên `value` với `config.min/max` số; action `WRITE_TAG` với `config.min/max`); `assertWithinWriteLimits(limits, tagId, value)` → `BadRequestException('Value is outside the limits of the widgets writing this tag')` cho số ngoài khoảng.
  - `runtime-access.service.ts` `buildRoleView` (~200-253): tính `writeLimits` từ widget mà role thấy; thêm vào `RoleView` và kiểu trả của `tagAccess`.
  - `runtime-tag-values.controller.ts:68-85` gọi `assertWithinWriteLimits` sau check `writableTagIds`.
  - Spec xác nhận quyền đã có: SWITCH binding TWO_WAY → tag thuộc `writableTagIds`; chỉ READ → không; RADIO_GROUP/CHECKBOX_GROUP (sau S1-08) vẫn đếm.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-server/src/modules/runtime/write-limits.ts (mới)
  - /Users/finepro/Workspace/fine-designer/designer-server/src/modules/runtime/write-limits.spec.ts (mới)
  - /Users/finepro/Workspace/fine-designer/designer-server/src/modules/runtime/runtime-access.service.ts
  - /Users/finepro/Workspace/fine-designer/designer-server/src/modules/runtime/runtime-access.service.spec.ts
  - /Users/finepro/Workspace/fine-designer/designer-server/src/modules/datasources/runtime-tag-values.controller.ts
  Acceptance: spec: NUMERIC_INPUT min 0 max 100 → 150 bị 400, 50 qua; 2 widget ghi cùng tag, 1 không giới hạn → không giới hạn phía đó; bool/string không bị kiểm; TWO_WAY được ghi, READ bị 403 như cũ. Swagger không đổi (body không đổi).
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-server && pnpm test -- runtime write-limits && pnpm build`.

- [ ] **S2-08. Trạng thái chất lượng dữ liệu từng widget (#5).** Phụ thuộc S1-02, S1-04.
  `widgetDataQuality(widget, snapshot): 'ok'|'bad'|'noValue'` trong `binding-values.utils.ts` (binding READ/TWO_WAY + tag của text template); `WidgetRenderer` khi `runtime` thêm `data-quality` + class theo D10 và nội dung sr-only/`title` i18n (`liveData.widgetBadQuality`, `liveData.widgetNoValue`). `LiveDataStatusBadge` thêm prop tuỳ chọn `onStaleChange(stale)` (gọi khi đổi trạng thái); `RuntimeLiveStatus` (S1-04) và `PreviewPage` đặt `data-live-stale` + class `group` trên container canvas.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/binding-values.utils.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/binding-values.utils.test.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/WidgetRenderer.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/WidgetRenderer.test.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/LiveDataStatusBadge.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/runtime/components/RuntimeLiveStatus.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/runtime/components/RuntimeShell.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/pages/PreviewPage.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/vi.ts, en.ts, zh.ts
  Acceptance: snapshot quality `Bad` → widget `data-quality="bad"` + text sr-only; tag thiếu → `noValue`; widget không bind → không đánh dấu; designer không đánh dấu; test badge gọi `onStaleChange(true)` sau 5 s (fake timers).
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets src/features/runtime && npm run validate && npm test`.

- [ ] **S2-09. Kiểm tra tích hợp Sprint 2.** Phụ thuộc S2-01..S2-08.
  Files: /Users/finepro/Workspace/fine-designer/.agents/tasks/widget-sprints/checklist.json
  Acceptance: mọi lệnh pass; ghi rõ những gì chưa kiểm được bằng tay (ghi PLC thật cần OPC UA simulator `opcua-simulator/` + DB — không tự chạy nếu chưa xác nhận môi trường).
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npm run validate && npm test && npm run build`; `cd /Users/finepro/Workspace/fine-designer/designer-server && pnpm test && pnpm build`.

## Sprint 3 — Làm cho dễ (#7, #9, preset thiết bị, quick wins 8–12, smart binding mode)

Mục tiêu: người dùng tìm thấy đúng widget, cấu hình trạng thái bằng bảng trực quan, kéo tag vào là chạy.

- [ ] **S3-01. Sắp xếp lại palette theo nhóm thu gọn (#7, QW6).** Phụ thuộc S1-05.
  Dựng lại `DEFAULT_PALETTE` (giữ `EXTENDED_PALETTE_ITEMS` hoặc đổi thành `ALL_PALETTE_ITEMS` cho `layout-templates.utils.ts:50-53` vẫn tra được mọi type cũ) theo nhóm và thứ tự:
  Basic (PANEL, TEXT, IMAGE, ICON Lucide, ICON SCADA) · Shapes (RECTANGLE, ELLIPSE, LINE) · Controls (BUTTON, preset "Nút nhấn nhả" = BUTTON `behavior:'momentary'`, preset "Nút bật/tắt" = BUTTON `behavior:'toggle'`, SWITCH, NUMERIC_INPUT, preset "Ô số có nút +/−" = NUMERIC_INPUT `showStepper:true`, SLIDER, TEXT_INPUT, SELECT, RADIO_GROUP, CHECKBOX) · Display (NUMERIC_VALUE đầu nhóm, LED, preset LED `appearance:'badge'`, PROGRESS_BAR, preset PROGRESS_BAR `showScale:true`, GAUGE, TANK, DATETIME, DURATION_DISPLAY, QUALITY_DISPLAY) · Data (CHART, REALTIME_TREND, TAG_TABLE) · Industrial (MOTOR, PUMP, VALVE, FAN, CONVEYOR, SENSOR, HEATER, CIRCUIT_BREAKER, PIPE) · Navigation (NAVIGATION_BUTTON, POPUP_BUTTON, LANGUAGE_SELECTOR) · Layout (POPUP) · Advanced (HTML).
  Không chèn từ palette: RADIO, GROUP, INDICATOR, LINEAR_GAUGE, PUSH_BUTTON, TOGGLE_BUTTON, ROCKER_BUTTON, IMAGE_CHANGER, CHECKBOX_GROUP, ALARM_LIST, ALARM_INFO, OPC_UA_DASHBOARD (D11, D15). Preset dùng `paletteId` riêng. Nhóm Shapes/Industrial/Navigation/Advanced mặc định thu gọn (`DesignerSidebar.tsx:352` khởi tạo `collapsedCategories`); thêm nhãn nhóm `shapes`, `navigation`, `advanced` vào `getCategoryLabel` (`:375-404`). Đổi nhãn i18n: CHART "Biểu đồ cột", REALTIME_TREND "Biểu đồ xu hướng", GAUGE "Đồng hồ tròn", QUALITY_DISPLAY "So sánh mục tiêu". Thêm `widgets.defaults.*` cho text mặc định của preset.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/constants/palette.constants.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/constants/palette.constants.test.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/DesignerSidebar.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/DesignerSidebar.test.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/utils/layout-templates.utils.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/vi.ts, en.ts, zh.ts
  Acceptance: test: các type ẩn không có trong `DEFAULT_PALETTE`; `paletteId` duy nhất; mọi type palette thuộc danh sách DB active; Sidebar render nhóm Industrial thu gọn, bấm mở ra thấy MOTOR; tìm kiếm "motor" vẫn thấy khi nhóm thu gọn; layout template vẫn dựng được (test hiện có pass).
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/designer && npm run validate && npm test`.

- [ ] **S3-02. Variant cho widget canonical + chuyển đổi type cũ do người dùng chủ động (#7, D11).** Phụ thuộc S2-05b, S3-01.
  Renderer: `IndicatorWidget` `appearance:'badge'` (pill có nền màu trạng thái); `ProgressBarWidget` `showScale` (vạch min/max); `NumericInputWidget` `showStepper` (nút −/+ dùng `step`, ghi qua `onValueChange` như ROCKER); `ButtonWidget` `behavior:'toggle'` (đọc value, textOn/textOff, `activeBackground`, ghi ngược qua binding ghi; không có binding → chỉ hiển thị). Util `legacyVariantOf(type)` + `convertLegacyWidget(widget)` trong `widget-variants.utils.ts`: INDICATOR→LED{appearance:'badge'}, LINEAR_GAUGE→PROGRESS_BAR{showScale:true}, PUSH_BUTTON→BUTTON, TOGGLE_BUTTON→BUTTON{behavior:'toggle'}, ROCKER_BUTTON→NUMERIC_INPUT{showStepper:true}, RADIO→RADIO_GROUP (đưa `label` thành 1 option nếu không có options); giữ bindings/actions/vị trí, giữ key config chung. Inspector type cũ hiện hint + nút "Chuyển sang …" (patch `type` + `config` qua `onChange`).
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/widget-variants.utils.ts (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/widget-variants.utils.test.ts (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/IndicatorWidget.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/DashboardWidgets.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/ControlWidgets.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/ButtonWidget.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/WidgetPropertyPanel.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/inspector/WidgetDesignPanel.tsx (select variant cho LED/PROGRESS_BAR/NUMERIC_INPUT/BUTTON)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/vi.ts, en.ts, zh.ts
  Acceptance: widget INDICATOR/LINEAR_GAUGE/TOGGLE_BUTTON/ROCKER_BUTTON/RADIO cũ render y như trước (test style/text cũ pass); convert giữ bindings và `value`; LED badge, PROGRESS_BAR scale, NUMERIC_INPUT stepper, BUTTON toggle có test render.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets src/features/designer && npm run validate && npm test`.

- [ ] **S3-03. GAUGE vẽ đồng hồ tròn thật (B10).** Độc lập.
  `GaugeWidget.tsx`: SVG cung 270°, track + cung giá trị theo min/max, số giữa làm tròn `decimals`, unit, `textColor`; giữ key config cũ (`color`, `trackColor`, `min`, `max`, `unit`).
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/GaugeWidget.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/GaugeWidget.test.tsx (mới)
  Acceptance: value = min → cung giá trị độ dài 0; value = max → full 270°; value 33.333 decimals 1 → "33.3"; có `role="meter"` + `aria-valuenow/min/max`.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets/components/GaugeWidget.test.tsx && npm run validate && npm test`.

- [ ] **S3-04a. State mapping: model, resolver, renderer đọc (#9, D12).** Phụ thuộc S1-02, S2-01.
  Types `StateMapping`, `StateRule`, `StateOutput` (`widgets/types/state-mapping.types.ts`, export qua `types/index.ts`); `resolveStateMapping(mapping, sourceValue)` + `stateMappingPatch(...)` trong `state-mapping.utils.ts` dùng `matchesRule`; `WidgetRenderer` áp patch vào effective config (nguồn = `values[mapping.source]` hoặc primary value; `hidden` xử lý như D2). Renderer đọc `stateColor`/`stateText`/`stateIcon`/`stateBlink`: TextWidget, IndicatorWidget, IndustrialWidget, IconWidget, PANEL (nền trong frame `WidgetRenderer`), ButtonWidget, NumericValueWidget. Blink: keyframe `fd-blink` trong `src/styles/designer.css` + `motion-reduce:animate-none`.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/types/state-mapping.types.ts (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/types/index.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/state-mapping.utils.ts (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/state-mapping.utils.test.ts (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/WidgetRenderer.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/TextWidget.tsx, IndicatorWidget.tsx, IndustrialWidgets.tsx, DashboardWidgets.tsx, ButtonWidget.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/styles/designer.css
  Acceptance: rule `== 2 → {color:'#ef4444', text:'Lỗi', blink:true}` với tag 2 → MOTOR màu đỏ, badge "Lỗi", có class blink; không rule nào khớp → `fallback`; `hidden:true` ở runtime → không render.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets && npm run validate && npm test`.

- [ ] **S3-04b. `StateMappingEditor` tái sử dụng + preset (#9).** Phụ thuộc S3-04a.
  Component `features/designer/components/state-mapping/StateMappingEditor.tsx`: bảng hàng (Select toán tử, Input giá trị, `ColorInput`, Input chữ, nút chọn icon mở `IconPickerDialog`, Switch nhấp nháy, Switch ẩn), thêm/xoá/lên/xuống (Button có `aria-label`), hàng "Mặc định", Select nguồn (property bound). Preset trong `state-mapping.constants.ts`: thiết bị 0 Dừng/1 Chạy/2 Lỗi, bool Tắt/Bật, van Đóng/Mở, mức cảnh báo Thấp/Cao; text preset dịch lúc chèn bằng `t()`. Gắn vào tab Data (`WidgetOperationPanel.tsx`) trong `InspectorSection` "Trạng thái" cho type hỗ trợ (`STATE_MAPPING_TYPES`).
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/state-mapping/StateMappingEditor.tsx (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/state-mapping/StateMappingEditor.test.tsx (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/constants/state-mapping.constants.ts (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/WidgetOperationPanel.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/vi.ts, en.ts, zh.ts
  Acceptance: chọn preset "Thiết bị" → `onConfigChange({stateMapping})` có 3 rule; đổi màu bằng ColorInput cập nhật rule; xoá hàng; mọi control có nhãn; dùng phím Tab đi hết hàng.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/designer/components/state-mapping && npm run validate && npm test`.

- [ ] **S3-05. Preset thiết bị trên palette + property bind mặc định của thiết bị.** Phụ thuộc S3-01, S3-04a.
  Item palette MOTOR/PUMP/VALVE/FAN/CONVEYOR/HEATER/CIRCUIT_BREAKER có `defaultConfig.stateMapping` từ preset phù hợp; `defaultBindingProperty` (`binding.utils.ts:10-41`) của thiết bị đổi `state` → `value` (renderer S2-01 hiểu `value`); `bindablePropertiesOf` thiết bị = `value, state, running, alarm, color, visible` (VALVE thêm `open`, CIRCUIT_BREAKER `closed,trip`) — thống nhất với DB `property_schema.bindable` hiện có để S4-06 đồng bộ ít lệch.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/constants/palette.constants.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/utils/binding.utils.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/utils/designer-utils.test.ts
  Acceptance: kéo tag số vào MOTOR mới → binding `value`; tag = 2 → hiển thị lỗi theo preset; bindable list theo trên.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/designer && npm run validate && npm test`.

- [ ] **S3-06. Smart default binding mode theo `tag.access` + BUTTON kéo tag thành action ghi (§3.3).** Phụ thuộc S2-03.
  `defaultBindingMode(type, property, access)` trong `binding.utils.ts`: property ghi được của control (SWITCH, CHECKBOX, RADIO_GROUP, RADIO, SELECT, NUMERIC_INPUT, TEXT_INPUT, SLIDER, TOGGLE_BUTTON, ROCKER_BUTTON, BUTTON có `behavior` momentary/toggle) + `READ_WRITE` → `TWO_WAY`, `WRITE` → `WRITE`, còn lại `READ`. `bindTag(widget, tagId, property?, mode?, access?)` dùng nó khi không truyền mode. Cập nhật caller: `DesignerCanvas.tsx:1629`, `InlineTagBinding.tsx:130`, `BulkBindingDialog.tsx:97`. BUTTON (`behavior` click) nhận tag ghi được khi thả lên → tạo CLICK `WRITE_TAG` (BOOL → `toggle`, khác → `set` 1) nếu chưa có action CLICK, toast i18n; tag chỉ đọc → bind `text` (bỏ mặc định `disabled`, `binding.utils.ts:18-21`).
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/utils/binding.utils.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/DesignerCanvas.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/inspector/InlineTagBinding.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/BulkBindingDialog.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/vi.ts, en.ts, zh.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/utils/designer-utils.test.ts, /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/DesignerCanvas.test.tsx
  Acceptance: SWITCH + tag READ_WRITE → TWO_WAY; LED + tag READ_WRITE → READ; BUTTON + tag BOOL READ_WRITE → action toggle được tạo; binding sẵn có giữ mode cũ.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/designer && npm run validate && npm test`.

- [ ] **S3-07. i18n + a11y DataBindingPanel, nhãn property binding (QW8, QW9).** Độc lập (đụng file của S2-06 → làm sau S2-06).
  Chuyển chuỗi hardcode (`DataBindingPanel.tsx:178,202,211-212,239,296,304,328,435,451`, …) sang `t()`; `aria-label` cho nút "⋮" (`:420-429`); nút xoá binding luôn hiện trên thiết bị không hover (`[@media(hover:none)]:opacity-100`); thay `prompt()` "Force value" (`:480`) bằng shadcn `Dialog` + `Input`; kiểu dữ liệu không biết → `t('designer.binding.unknownType')` thay `'Float'` (`:324,381`); bỏ `GripVertical` trang trí. Nhãn property: map `designer.binding.props.<key>` (value, text, color, visible, disabled, state, running, alarm, open, closed, trip, src, opacity, series, options, fillColor, target, label…) với fallback key thô; dùng ở DataBindingPanel, InlineTagBinding, BulkBindingDialog. Thêm binding thứ 2 mở picker property thay vì tự chọn property chưa dùng (`:128-130`).
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/DataBindingPanel.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/inspector/InlineTagBinding.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/BulkBindingDialog.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/utils/binding-labels.utils.ts (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/vi.ts, en.ts, zh.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/DataBindingPanel.test.tsx
  Acceptance: test locale `en` không còn chữ Việt trong panel; nút "⋮" có accessible name; menu property hiện "Giá trị"/"Màu" (vi); Force value mở Dialog.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/designer/components/DataBindingPanel.test.tsx && npm run validate && npm test`.

- [ ] **S3-08. LegacyDesignPanel: fallback theme sáng + field còn thiếu (QW10, B11).** Độc lập.
  `WidgetPropertyPanel.tsx`: fallback `textColor` `#e2e8f0` (`:235,239`) → `#334155`; `fill` `#1e293b` (`:248`) → `#ffffff`, stroke fallback `#dbe3ef`. Thêm field: PIPE `direction` (Select), `flowing` (Switch), `flowColor`; QUALITY_DISPLAY `target`, `tolerance`, `decimals`; DATETIME `format` (`datetime|date|time`, renderer `DateTimeWidget` đọc qua `Intl`); DURATION_DISPLAY `sourceUnit` (`s|ms|min`, renderer đọc); LANGUAGE_SELECTOR `color`, `iconSize`; ALARM_INFO `title`, `severity`, `message`, `source`; SLIDER `label`, `min`, `max`, `step`; TANK `label`, `min`, `max`, `decimals`; thiết bị: segmented "Xem trước: Chạy/Dừng/Lỗi" ghi `state`/`alarm`.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/WidgetPropertyPanel.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/DashboardWidgets.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/vi.ts, en.ts, zh.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/WidgetPropertyPanel.test.tsx
  Acceptance: test: PIPE có field Hướng/Đang chảy; đổi format DATETIME → renderer đổi; fallback màu chữ không còn `#e2e8f0`.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/designer/components/WidgetPropertyPanel.test.tsx && npm run validate && npm test`.

- [ ] **S3-09. BUTTON dùng `IconPickerDialog` (QW11).** Độc lập.
  Thay ô gõ tên icon (`WidgetDesignPanel.tsx:442-449`) bằng nút mở `IconPickerDialog` (như ICON) + nút xoá icon; giữ key `icon`/`iconPosition`.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/inspector/WidgetDesignPanel.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/WidgetPropertyPanel.test.tsx
  Acceptance: chọn icon trong dialog → `onConfigChange({icon:'play'})`; nút xoá → `icon: undefined`.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/designer && npm run validate && npm test`.

- [ ] **S3-10. Dọn field/type inspector "ma" (QW12).** Phụ thuộc S2-01, S3-08.
  Xoá `FRAME`, `CONTAINER` khỏi `CONTEXTUAL_DESIGN_TYPES` (`inspector.utils.ts:37-59`) và nhánh chết trong `WidgetDesignPanel.tsx`; xác nhận bằng test rằng LINEAR_GAUGE `trackColor`, TANK `label/min/max`, SLIDER `label` có tác dụng ở renderer (đã làm S2-01/S2-02); nếu còn field inspector nào renderer không đọc (rà `WidgetDesignPanel.tsx`, `WidgetPropertyPanel.tsx`) thì cho renderer đọc hoặc bỏ field, ghi lại trong `findings` của checklist.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/utils/inspector.utils.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/inspector/WidgetDesignPanel.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/widget-bound-values.test.tsx
  Acceptance: type-check sạch; test hồi quy 3 field trên pass.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npm run validate && npm test`.

- [ ] **S3-11. Kiểm tra tích hợp Sprint 3.** Phụ thuộc S3-01..S3-10.
  Files: /Users/finepro/Workspace/fine-designer/.agents/tasks/widget-sprints/checklist.json
  Acceptance: mọi lệnh pass; soát breakpoint 900px/600px của sidebar palette (mô tả trong báo cáo nếu không có trình duyệt).
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npm run validate && npm test && npm run build`.

## Sprint 4 — Nền tảng (#10, §3.1, đồng bộ `property_schema`, quyết định alarm/historian)

Mục tiêu: một registry FE duy nhất điều khiển palette, inspector, binding; bỏ LegacyDesignPanel; tên property thống nhất có tương thích ngược; test chống drift FE ⇔ DB.

- [ ] **S4-01. Registry định nghĩa widget FE (#10, D14).** Phụ thuộc Sprint 3.
  Thư mục `features/widgets/definitions/`: `widget-definition.types.ts` (`WidgetPropDef { key, labelKey, kind: 'text'|'number'|'color'|'enum'|'bool'|'options'|'icon'|'tag'|'json', default?, min?, max?, step?, unit?, options?: {value,labelKey}[], group: 'content'|'data'|'appearance'|'behavior'|'layout', bindable?, writable?, showIf?: {key, equals}, aliases?: string[] }`, `WidgetDefinitionFE { type, labelKey, category, kind: 'display'|'control'|'container'|'data'|'equipment'|'shape'|'navigation'|'code', defaultSize, defaultConfig, props, persisted: boolean, legacyOf?: string }`); `widget-definitions.ts` khai báo đủ mọi type uppercase của `widget-registry.ts` (kể cả type cũ, `persisted:false` cho OPC_UA_DASHBOARD); `widget-definitions.utils.ts`: `getWidgetDefinition(type)` (không phân biệt hoa thường), `bindablePropertiesFromDefinition`, `writablePropertiesFromDefinition`, `propsByGroup`, `visibleProps(def, config)`. Field list lấy từ inspector hiện tại (WidgetDesignPanel + LegacyDesignPanel sau S3-08) và renderer.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/definitions/widget-definition.types.ts (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/definitions/widget-definitions.ts (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/definitions/widget-definitions.utils.ts (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/definitions/widget-definitions.test.ts (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/index.ts (export non-UI)
  Acceptance: test: mọi key uppercase của `widgetRegistry` có definition; key prop không trùng trong một type; `labelKey` tồn tại trong `vi.ts` (dùng `i18n.exists`); `writable` ⊆ `bindable`.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets/definitions && npm run validate && npm test`.

- [ ] **S4-02. Palette, binding, writable đọc từ registry.** Phụ thuộc S4-01.
  `palette.constants.ts` dựng `DEFAULT_PALETTE` từ registry (`defaultSize`/`defaultConfig`/`labelKey`) + danh sách preset/nhóm (giữ `paletteId`, icon Lucide); `bindablePropertiesOf`, `defaultBindingProperty`, `defaultBindingMode` (`binding.utils.ts`) và `writablePropertyOf` (`binding-write.utils.ts`) đọc registry; xoá map `byType` hardcode và nhánh `definition.propertySchema` (D14).
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/constants/palette.constants.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/utils/binding.utils.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/binding-write.utils.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/utils/designer-utils.test.ts, palette.constants.test.ts
  Acceptance: toàn bộ test palette/binding của Sprint 1–3 pass không sửa assertion hành vi (chỉ sửa import nếu cần).
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/designer src/features/widgets && npm run validate && npm test`.

- [ ] **S4-03. Inspector generic dựng từ schema — bước 1.** Phụ thuộc S4-01.
  `GenericPropertySections.tsx` (`features/designer/components/inspector/`): render props theo `group` bằng `InspectorSection`; `kind` → control: text `Input`, number `NumberInput` (min/max/step/unit), color `ColorInput`, enum `Select`, bool `InspectorToggle`, options `OptionListEditor`, icon `IconPickerDialog`, tag `InlineTagBinding`; tôn trọng `showIf`; nhãn qua `labelKey`. Chuyển sang generic các type đang ở LegacyDesignPanel nhóm hiển thị/thiết bị: MOTOR, PUMP, VALVE, CONVEYOR, FAN, SENSOR, HEATER, CIRCUIT_BREAKER, TANK, PIPE, LED, INDICATOR, GAUGE, LINEAR_GAUGE, NUMERIC_VALUE, DATETIME, DURATION_DISPLAY, QUALITY_DISPLAY (`WidgetPropertyPanel.tsx:52-79` route).
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/inspector/GenericPropertySections.tsx (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/inspector/GenericPropertySections.test.tsx (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/WidgetPropertyPanel.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/WidgetPropertyPanel.test.tsx
  Acceptance: mỗi type đã chuyển có đủ field như sau S3-08 (test liệt kê nhãn field); sửa field gọi `onConfigChange` đúng key; `showIf` ẩn field khi điều kiện sai.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/designer/components && npm run validate && npm test`.

- [ ] **S4-04. Inspector generic — bước 2, retire `LegacyDesignPanel`.** Phụ thuộc S4-03.
  Chuyển nốt RECTANGLE, ELLIPSE, LINE, IMAGE_CHANGER, TOGGLE_BUTTON, ROCKER_BUTTON, SLIDER, NAVIGATION_BUTTON, POPUP_BUTTON, LANGUAGE_SELECTOR, ALARM_LIST, ALARM_INFO, POPUP, HTML; xoá `LegacyDesignPanel` (`WidgetPropertyPanel.tsx:79-347`); route: `CONTEXTUAL_DESIGN_TYPES` → `WidgetDesignPanel`, còn lại → `GenericPropertySections`. `MultiWidgetPropertyPanel` nếu dùng field list legacy thì đọc registry.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/WidgetPropertyPanel.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/MultiWidgetPropertyPanel.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/WidgetPropertyPanel.test.tsx
  Acceptance: không còn symbol `LegacyDesignPanel`; mọi type trong registry mở inspector không lỗi (test lặp qua registry); test RADIO/CHECKBOX section hiện có (`WidgetPropertyPanel.test.tsx:182`) vẫn pass.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/designer && npm run validate && npm test && npm run build`.

- [ ] **S4-05. Quy ước tên property + config migration on read (§3.1, D13).** Phụ thuộc S4-01.
  `widget-config-migration.utils.ts`: `normalizeWidgetConfig(type, config)` dùng `aliases` trong registry (alias → canonical chỉ khi canonical chưa có; xoá key alias), idempotent. Gọi trong `normalizeWidget` (`widget-model.utils.ts:18`, áp cho designer store/reducer) và trong `WidgetRenderer` cho config + bound values (release cũ). Renderer đổi sang đọc tên chuẩn (`activeColor`/`inactiveColor`/`checkColor`/`color`), bỏ chuỗi `??` alias trong `ControlWidgets.tsx:129-131,...`, `IndicatorWidget`, `IndustrialWidgets`, `TankWidget`. Inspector (WidgetDesignPanel + registry) chỉ ghi tên chuẩn. Không đổi `binding.property` đã lưu.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/widget-config-migration.utils.ts (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/widget-config-migration.utils.test.ts (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/widget-model.utils.ts
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/WidgetRenderer.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/ControlWidgets.tsx, IndicatorWidget.tsx, IndustrialWidgets.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/inspector/WidgetDesignPanel.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/stores/designer.store.test.ts
  Acceptance: config cũ `{checkedColor:'#f00'}` render giống `{activeColor:'#f00'}`; LED `colorOn` cũ vẫn đúng màu; binding `fillColor` của TANK vẫn đổi màu; payload lưu (`design-payload.utils.ts`) sau khi nạp không còn key alias; normalize 2 lần = 1 lần.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets src/features/designer && npm run validate && npm test`.

- [ ] **S4-06. Đồng bộ DB `property_schema`/`default_config` + test so FE registry ⇔ DB (#10, D14).** Phụ thuộc S4-01, S4-05.
  1. Manifest `database/catalog/widget-catalog.json`: mảng `{ type, category, isActive, defaultConfig, propertySchema: { sections, bindable, writable, props: [{key, kind, group}] } }` cho mọi type có row DB (gồm HMI_COMPONENT/HMI_CONTAINER `isActive:false`).
  2. Migration 027 cặp đôi (định dạng như S1-07): `UPDATE widget_definitions SET property_schema = …, default_config = …` theo manifest (default_config dùng tên chuẩn D13, ví dụ LED `activeColor/inactiveColor`), chỉ cho type có trong manifest; idempotent.
  3. Test FE `widget-catalog.test.ts`: đọc manifest bằng `node:fs` (`path.resolve(__dirname, '../../../../../database/catalog/widget-catalog.json')`); mọi definition `persisted:true` có trong manifest, `isActive`, `bindable`/`writable` bằng nhau; type manifest không có ở FE chỉ được là HMI_COMPONENT/HMI_CONTAINER.
  4. Spec BE `widget-catalog.spec.ts`: manifest hợp lệ; mọi `LEGACY_NATIVE_TYPES` (trừ `UNKNOWN`, `OPC_UA_DASHBOARD`) có trong manifest.
  5. E2E BE `test/widget-catalog.e2e-spec.ts`: query `widgetDefinition.findMany` so với manifest (type set, isActive, bindable). Chạy chỉ khi DB local đã migrate và được xác nhận; nếu không → ghi "chưa chạy".
  6. Cập nhật `database/docs/database-schema.md` §2.8 (shape `property_schema` mới, manifest là nguồn) và `database/README.md` (lệnh 027).
  Files:
  - /Users/finepro/Workspace/fine-designer/database/catalog/widget-catalog.json (mới)
  - /Users/finepro/Workspace/fine-designer/database/migrations/027_sync_widget_property_schema.sql (mới)
  - /Users/finepro/Workspace/fine-designer/designer-server/prisma/migrations/20261011000000_sync_widget_property_schema/migration.sql (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/definitions/widget-catalog.test.ts (mới)
  - /Users/finepro/Workspace/fine-designer/designer-server/src/modules/widget-definitions/widget-catalog.spec.ts (mới)
  - /Users/finepro/Workspace/fine-designer/designer-server/test/widget-catalog.e2e-spec.ts (mới)
  - /Users/finepro/Workspace/fine-designer/database/docs/database-schema.md
  - /Users/finepro/Workspace/fine-designer/database/README.md
  Acceptance: test FE + spec BE pass; 2 file migration chỉ khác quote/`::jsonb`; KHÔNG apply.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets/definitions && npm run validate && npm test`; `cd /Users/finepro/Workspace/fine-designer/designer-server && pnpm test -- widget-catalog && pnpm build`.

- [ ] **S4-07. Bộ đệm xu hướng phía client (tối thiểu, KHÔNG phải historian — D15).** Phụ thuộc S1-03.
  `trend-buffer.utils.ts` (module-level `Map<tagId, ring buffer {t, v}>`, cắt theo `timeWindowSeconds` mặc định 300 và tối đa 2000 điểm, `maxPoints` là alias cũ); `LineChartWidget`/`BarChartWidget` lấy lịch sử theo tagId của binding `value`/`series` thay vì `useState` cục bộ (`LineChartWidget.tsx:46`, `BarChartWidget.tsx:29-35`) → không mất khi đổi màn hình trong cùng phiên; hiện nhãn thời gian đầu/cuối theo locale (`Intl`). Inspector REALTIME_TREND thêm `timeWindowSeconds`.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/trend-buffer.utils.ts (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/utils/trend-buffer.utils.test.ts (mới)
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/widgets/components/LineChartWidget.tsx, BarChartWidget.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/features/designer/components/inspector/WidgetDesignPanel.tsx
  - /Users/finepro/Workspace/fine-designer/designer-web/src/i18n/locales/vi.ts, en.ts, zh.ts
  Acceptance: unmount rồi mount lại widget cùng tag → còn lịch sử; điểm cũ hơn cửa sổ bị cắt (fake timers); runtime chưa có giá trị vẫn hiện "Chưa có dữ liệu" (S1-03).
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets && npm run validate && npm test`.

- [ ] **S4-08. AI agent không tự đề xuất widget alarm mẫu (D15).** Độc lập.
  Thêm một dòng vào `DESIGN_AGENT_INSTRUCTIONS` (`designer-agent.resource.ts:3-15`): ALARM_LIST/ALARM_INFO chỉ hiển thị dữ liệu mẫu cho tới khi có nguồn alarm, chỉ dùng khi người dùng yêu cầu rõ. Cập nhật spec nếu có assert danh sách.
  Files:
  - /Users/finepro/Workspace/fine-designer/designer-server/src/modules/designer-agent/designer-agent.resource.ts
  - /Users/finepro/Workspace/fine-designer/designer-server/src/modules/designer-agent/designer-agent.service.spec.ts (nếu bị ảnh hưởng)
  Acceptance: `pnpm test -- designer-agent` pass.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-server && pnpm test -- designer-agent && pnpm build`.

- [ ] **S4-09. Kiểm tra tích hợp Sprint 4 + báo cáo cuối.** Phụ thuộc S4-01..S4-08.
  Chạy đủ kiểm tra; báo cáo: file đã đổi theo sprint, migration 026/027 "chưa apply" (lệnh apply dành cho người dùng: `pnpm prisma:deploy` trong designer-server sau khi xác nhận DB local, hoặc `psql -f` theo `database/README.md`), e2e chưa chạy nếu không có DB, quyết định alarm/historian HOÃN (D15).
  Files: /Users/finepro/Workspace/fine-designer/.agents/tasks/widget-sprints/checklist.json
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npm run validate && npm test && npm run build`; `cd /Users/finepro/Workspace/fine-designer/designer-server && pnpm test && pnpm build`.

## Phụ thuộc giữa sprint (tóm tắt)

- S1-01 → S1-02 → (S2-01, S2-02, S2-03, S2-08, S3-04a). S1-05 → S3-01. S1-07/S1-08 (BE) độc lập FE nhưng phải xong trước khi kiểm thử thủ công lưu RADIO_GROUP/CHECKBOX.
- S2-03 → S2-04 → S2-05a → S2-05b → S3-02. S2-03 → S2-06, S3-06. S2-07 (BE) độc lập.
- S3-04a → S3-04b, S3-05. S3-08 → S4-03/S4-04 (registry lấy field list sau khi bổ sung).
- S4-01 → S4-02, S4-03 → S4-04; S4-01 → S4-05 → S4-06.

## Rủi ro đã biết

- Effective config (S1-02) có thể làm một widget đang "vô tình đúng" thay đổi hiển thị khi binding phụ trước đây bị bỏ qua nay có tác dụng (ví dụ LED bind `color`). Đó là hành vi mong muốn theo review; test hồi quy trong S1-02/S2-01 ghi rõ.
- Ngừng merge default (S1-08): widget tạo bởi client khác FE qua `PUT /design` mà không gửi config đầy đủ sẽ không còn nhận default DB. Trong repo chỉ FE dùng endpoint này (agent và `POST /widgets` vẫn merge).
- Ghi PLC thật chưa kiểm được tự động (cần OPC UA + DB); test dùng mock service.
- Migration 026/027 chưa apply ở đâu cả.
