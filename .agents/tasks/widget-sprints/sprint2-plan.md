# Sprint 2 — Làm cho dùng được: kế hoạch triển khai

Nguồn: `plan.md` (D1–D16, mục Sprint 2), `checklist.json` (S2-01..S2-09), `sprint1-report.md`, `sprint1-review.md`, `widget-ux-review.md` (#1, #3, #4, #5, B1, B2, B4, §3.6). Plan này xác nhận lại vị trí code thật ở working tree (đã có thay đổi Sprint 1 chưa commit, xây tiếp, không revert) và chốt các điểm `plan.md` còn để ngỏ.

Thực thi: 5 FEAT tuần tự (artifact ở `.agents/tasks/widget-sprints/task-sprint2/`), sau đó vòng fixer + reviewer (verdict ở `.agents/tasks/widget-sprints/sprint2-review.json`), cuối cùng bước báo cáo. Ánh xạ: FEAT-001 = S2-01 + S2-02; FEAT-002 = S2-07; FEAT-003 = S2-03 + S2-04; FEAT-004 = S2-05a + S2-05b + S2-06; FEAT-005 = S2-08 + follow-up Sprint 1; vòng fixer = S2-09.

## 0. Quy tắc (nhắc lại từ plan.md §0, bắt buộc)

- Làm ở `/Users/finepro/Workspace/fine-designer` (không worktree). Không `git add/commit/push/stash/checkout/restore/reset`. Không đọc `.env`. Không `prisma migrate/deploy`, seed, reset DB.
- Không sửa `dist/`, `node_modules/`, Prisma Client. `designer-web/tsconfig.tsbuildinfo` sẽ bị `npm run build` ghi lại: không sửa tay, không revert, nêu trong báo cáo là "không đưa vào commit".
- Prettier chỉ chạy trên file mình sửa: FE `npx prettier --write <file>`, BE `pnpm exec prettier --write <file>`. Không chạy `npm run format`, `pnpm lint`, `pnpm format`. Không đụng `designer-server/src/modules/screens/screens.service.ts` trong Sprint 2 (tránh thêm churn; reflow cũ của Sprint 1 để nguyên và nêu trong báo cáo).
- Mọi chuỗi UI mới qua `t()` và có key ở cả `designer-web/src/i18n/locales/vi.ts`, `en.ts`, `zh.ts`. UI dùng shadcn/ui (`designer-web/src/common/components/ui/`: `Button`, `AlertDialog`, `Select`, `Input`, `Switch`, `Checkbox`…) và Tailwind token.
- Lệnh kiểm tra:
  - FE: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run <đường dẫn> && npm run validate && npm test` (`npm run build` ở bước tích hợp). `format:check` hiện đã fail ở 2 file không thuộc sprint (`DesignerWorkspace.tsx`, `widget-styles.test.tsx`): không sửa, ghi nhận; mọi file Sprint 2 phải sạch prettier.
  - BE: `cd /Users/finepro/Workspace/fine-designer/designer-server && pnpm test -- <pattern> && pnpm build && pnpm exec eslint <file đã sửa>`; `pnpm test` đầy đủ ở bước tích hợp; `pnpm test:e2e` không chạy (chưa xác nhận DB local).
- Xong task nào thì đặt `done: true` cho id đó trong `checklist.json`.

## 1. Khảo sát: hiện trạng đã xác nhận

| Khu vực | Hiện trạng (file:dòng) |
| --- | --- |
| Effective config | `WidgetRenderer.tsx:66-72` đã gộp `{...config, ...boundValues}`; `disabled` bound → `isActiveState`. Renderer nào đọc `config.<key>` là tự nhận giá trị bound. Mọi `return null` sớm nằm trước khi có hook (dòng 52-64) — thêm hook phải đặt TRƯỚC các return đó. |
| Thiết bị | `IndustrialWidgets.tsx:24-26` `running` chỉ nhận `config.running === true` hoặc chuỗi `running/open/on`; `alarm = config.alarm === true`; không đọc `value`, `color`; badge `text-[9px]`. |
| TANK | `IndustrialWidgets.tsx:62-90` clamp 0..100 bỏ qua `min/max`, không label, màu chỉ `fillColor` (bindable là `color`), không `decimals`. |
| PIPE | `:92-110` `config.flowing` truthy kiểu JS (chuỗi `'0'` = chảy). Không có trong `bindablePropertiesOf`. |
| LED/INDICATOR | `IndicatorWidget.tsx` dùng `isActiveState` (Sprint 1) nhưng KHÔNG đọc `config.color` dù `color` bindable. |
| GAUGE | `GaugeWidget.tsx` đọc `color`, `trackColor`, `textColor`; không `decimals`. |
| LINEAR_GAUGE | `DashboardWidgets.tsx:315-340` không đọc `trackColor`, `textColor`, `decimals`. |
| PROGRESS_BAR | `DashboardWidgets.tsx:190-268` đọc `color`, `trackColor`, `decimals` — đúng. |
| NUMERIC_VALUE | `DashboardWidgets.tsx:26-96` bindable `color` nhưng chỉ đọc `textColor`. |
| TEXT/ICON | TEXT đọc `color` qua `resolveTextStyle` (Sprint 1 có test); ICON đọc `config.color` (`:147,169`). Đúng. |
| Control hiển thị | `ControlWidgets.tsx`: TEXT_INPUT `readOnly` (:40); SELECT là `<div>` (:51-65); RADIO/CHECKBOX `=== true` (:124, :258); SWITCH tự map (:331-337); TOGGLE_BUTTON không nhận `value` (:378-381); NUMERIC_INPUT `readOnly` (:425); SLIDER không nhận `value`, `readOnly` (:447-470); ROCKER chỉ hiển thị (:298-315). |
| BUTTON | `ButtonWidget.tsx` đọc `text`, `disabled` từ config → đã có tác dụng nhờ effective config; chưa có test bound, chưa có `behavior`. |
| `bindablePropertiesOf` | `designer/utils/binding.utils.ts:44-77`: nhánh `propertySchema` (D14, Sprint 4 mới bỏ — giữ nguyên); thiếu CONVEYOR/SENSOR/HEATER/CIRCUIT_BREAKER, PIPE, CHECKBOX, RADIO_GROUP, SELECT, TEXT_INPUT, ROCKER_BUTTON, LINEAR_GAUGE, ICON; không có `running`/`alarm`. |
| Đường ghi FE | `WidgetRenderer` chỉ ghi qua CLICK `WRITE_TAG` (:94-103). `onWriteTag` kiểu `void` ở `WidgetRenderer.tsx:35`, `RuntimeWidgetCanvas.tsx:20`. `RuntimePopupDialog.tsx:99-111` KHÔNG nhận/truyền `onWriteTag` (popup screen không ghi được). Hook: `useRuntimeTagWriter` (`runtime/hooks/useRuntimeData.ts:115-139`, `mutate` + toast + `onOutdated`), `useTagWriter` (`tags/hooks/useTagWriter.ts`, Preview, consumer `designer`). Chưa có test cho 2 hook. |
| Action increment | `widget-actions.utils.ts:33-37` không clamp; `WriteTagActionConfig` chỉ có `mode`, `value`. Inspector `WidgetActionsPanel.tsx:225-250`. |
| Binding mode UI | `DataBindingPanel.tsx:452-466` (DropdownMenu READ/WRITE/TWO_WAY, không chặn); `inspector/InlineTagBinding.tsx:110-116` (select mode khi `showMode`). Tag có `access?: string` (`tags/types/tag.types.ts`). |
| Inspector | `inspector/WidgetDesignPanel.tsx`: `ButtonDesign` :429, `SwitchDesign` :518, `InputDesign` :618 (NUMERIC_INPUT/TEXT_INPUT/SELECT — chưa có min/max/step), `SelectionControlDesign` :723. TOGGLE_BUTTON/SLIDER/ROCKER ở `WidgetPropertyPanel.tsx` `LegacyDesignPanel` :81 (`RANGE_TYPES` :43 đã có min/max cho SLIDER). |
| Quality | `LiveDataStatusBadge.tsx` (`STALE_AFTER_MS = 5_000` cục bộ, `startsWith('GOOD')`); TagTable làm mờ ô khi quality ≠ good (`DataWidgets.tsx:121-128`). `TagValueState = { value, quality, timestamp, datasourceId }`. Chưa có `tooltip` primitive trong `ui/` → dùng `title` + `sr-only` (không thêm dependency). |
| Server ghi runtime | `datasources/runtime-tag-values.controller.ts:59-85`: đã kiểm `viewer.canWrite` (403), `assertActiveRelease` (409), `tagAccess().writableTagIds` cho viewer bị giới hạn (403). `TagWriteService.write` (`tag-write.service.ts:42-98`): đã kiểm kiểu value, tag thuộc project (404), `access ∈ {WRITE, READ_WRITE}` (403 "Tag is read-only"), OPC UA, trạng thái project, `releases.writableTagIds` (403). Binding `WRITE/TWO_WAY` → `write/readwrite` (`hmi-core/legacy-converter.ts:122-127`) được `collectReferences` đếm là ghi. THIẾU: giới hạn min/max phía server; spec cho controller `write` (chưa có file spec). `RoleView` (`runtime-access.service.ts:27-39`), `buildRoleView` (:199-253); viewer unrestricted → `tagAccess` trả `undefined`. |

## 2. Quyết định cho Sprint 2 (bổ sung D1–D16, implementer không chọn lại)

E1. Không thêm engineering min/max vào model `Tag`, không có migration ở Sprint 2. Giới hạn ghi khai báo trên widget/action (D9) và server suy ra từ release. Lý do: tag dùng chung nhiều widget, giới hạn thao tác thuộc về control; tránh đụng schema/DTO/Tag UI khi chưa có nghiệp vụ; số `027` đã dành cho migration `property_schema` của Sprint 4 (D14). Khi cần giới hạn kỹ thuật theo tag, chỗ phù hợp là `tags.config` (JSON đã có) ở sprint sau, không cần thêm cột. → Sprint 2 không sửa `schema.prisma`, `database/migrations`, `database-schema.md`.

E2. Kiểu writer: `type TagWriter = (tagId: string, value: TagWriteValue) => Promise<boolean> | void`, `TagWriteValue = number | boolean | string`, khai báo ở `widgets/types/widget-component.types.ts`. `WidgetRenderer` chuẩn hoá `Promise.resolve(onWriteTag(...)).then((ok) => ok !== false, () => false)`, nên test cũ dùng `vi.fn()` vẫn chạy. Hai hook thật đổi sang `mutateAsync`, giữ toast như cũ, resolve `true`/`false`, không throw.

E3. Popup screen ghi được: `RuntimePopupDialog` nhận `onWriteTag` và truyền vào `WidgetRenderer`; `RuntimeShell` và `PreviewPage` truyền writer. Server đã tính tag ghi của popup screen vào release, nên đây là sửa lỗi thiếu dây, không đổi quyền.

E4. Ghi từ control (D6): chỉ khi `runtime && onWriteTag && !effectiveConfig.disabled` và widget có binding `WRITE`/`TWO_WAY` có `tagId` trên property `value`, với type thuộc `WRITABLE_CONTROL_TYPES = SWITCH, CHECKBOX, RADIO, RADIO_GROUP, SELECT, TOGGLE_BUTTON, NUMERIC_INPUT, TEXT_INPUT, SLIDER, ROCKER_BUTTON, BUTTON, PUSH_BUTTON` (BUTTON/PUSH_BUTTON chỉ khi `behavior === 'momentary'`). Binding có `rules` hoặc `format` là không ghi được. Giá trị UI → tag: nghịch đảo `(ui - offset) / (multiplier·scale)`; tag hiện tại là number và UI là bool → `1/0`; tag bool và UI number/chuỗi số → `!== 0`; tag number và UI chuỗi số → `Number`; `invert` đảo bool. Widget vừa có binding ghi vừa có CLICK `WRITE_TAG` cùng tag → bỏ CLICK action.

E5. Pending/rollback: hook `useWidgetWrite` (file `widgets/hooks/useWidgetWrite.ts`) gọi ở đầu `WidgetRenderer` trước mọi early return. State `{ value, phase: 'writing' | 'settling' } | null`. Khi ghi: `phase='writing'`, renderer nhận `value = pending.value`, `writePending = true`. Thành công → `phase='settling'`: giữ giá trị lạc quan đến khi reading của tag đổi `timestamp`/`value` hoặc sau `WRITE_SETTLE_MS = 3000`. Thất bại/huỷ → xoá ngay (về giá trị tag), toast lỗi do hook writer hiện. Unmount → huỷ timer.

E6. Xác nhận (D8): `config.confirm === true` (widget) hoặc `action.config.confirm === true` (CLICK `WRITE_TAG`; key `confirm` đã có trong `hmi-core/types.ts:122`) → shadcn `AlertDialog` từ `WidgetWriteGuardProvider`, nội dung `config.confirmMessage`/`action.config.confirmMessage` hoặc `t('widgets.write.confirmDefault', { name, value })`. Không có provider (designer canvas) → ghi thẳng. Momentary không hỗ trợ xác nhận (pointerdown không chờ dialog được): renderer bỏ qua `confirm`, inspector ẩn toggle khi `behavior='momentary'`.

E7. Giới hạn: NUMERIC_INPUT ngoài `[min,max]` → không ghi, lỗi inline `role="alert"` (không tự clamp); SLIDER/ROCKER clamp vào `[min,max]` và làm tròn theo `step`; increment action clamp vào `action.config.min/max`, đã ở biên → `undefined` (không ghi). Server kiểm cùng giới hạn (E8).

E8. Server `writeLimits` (D9): tính từ các widget trong release mà viewer thấy (unrestricted → toàn bộ widget). Mỗi widget ghi tag `T` góp một khoảng: binding `WRITE/TWO_WAY` trên `value` dùng `config.min/max` (chuyển sang đơn vị tag bằng nghịch đảo transform; hệ số âm → đổi chỗ min/max; binding có rules/format → bỏ qua); action `WRITE_TAG` dùng `action.config.min/max`. Hợp các khoảng: nếu MỘT widget ghi `T` mà không khai báo giới hạn → `T` không giới hạn. Chỉ kiểm giá trị number; bool/string bỏ qua. Lỗi → `400 BadRequestException('Value is outside the limits of the widgets writing this tag')`. Body/Swagger không đổi.

E9. Chất lượng dữ liệu từng widget (thay phần stale của D10): ngoài `data-quality` theo snapshot, trạng thái stale toàn màn hình đi qua React context `LiveDataStaleContext` (file `widgets/hooks/useLiveDataStale.ts`) do `RuntimeShell`/`PreviewPage` cung cấp, thay vì CSS `group-data-*`. Lý do: cần `title`/sr-only lý do trên từng widget, CSS group không làm được. Ưu tiên: `bad` > `noValue` > `stale` > `ok`. Hiển thị (chỉ khi `runtime` và widget có binding đọc/text template): `bad` = viền `outline-dashed outline-2 outline-amber-500` + icon `TriangleAlert` 12px góc phải trên (aria-hidden) + `<span className="sr-only">`; `noValue` = `opacity-50`; `stale` = `opacity-60`; cả ba có `title` i18n. Ngưỡng stale: giữ 5 s kể từ lần server xác nhận cuối (`dataUpdatedAt`), chuyển `STALE_AFTER_MS` sang `widgets/constants/live-data.constants.ts` dùng chung (timestamp PLC không dùng được vì subscription chỉ báo khi đổi giá trị — xem chú thích ở `LiveDataStatusBadge`). Ghi vẫn được phép khi quality xấu.

E10. Vùng chạm 44 px ở runtime: phần tử tương tác chiếm toàn bộ khung widget; thêm hằng `RUNTIME_HIT_TARGET_CLASS` (`widgets/constants/runtime-controls.constants.ts`) = pseudo-element `after:` căn giữa, tối thiểu `size-11` và không nhỏ hơn khung, để widget nhỏ hơn 44 px vẫn có vùng chạm 44 px mà không đổi kích thước widget. Designer (`runtime=false`) không có class này và không có handler.

E11. SELECT runtime dùng shadcn `Select` (`SelectTrigger` có `aria-label` = `config.label` hoặc tên widget); designer giữ `<div>` tĩnh để không cướp drag canvas. Test Radix Select trong jsdom: polyfill `Element.prototype.hasPointerCapture/releasePointerCapture/scrollIntoView` ngay trong file test (không sửa `src/test/setup.ts`).

E12. Bindable (bảng mới của `bindablePropertiesOf`, chỉ liệt kê key mà renderer thật sự đọc; giữ nhánh `propertySchema`):

| Type | Bindable |
| --- | --- |
| TEXT | text, color, visible |
| BUTTON, PUSH_BUTTON, NAVIGATION_BUTTON, POPUP_BUTTON | text, disabled, visible (+ value cho BUTTON/PUSH_BUTTON, dùng khi momentary) |
| INDICATOR, LED | value, state, color, visible |
| GAUGE, LINEAR_GAUGE, PROGRESS_BAR, TANK | value, color, visible |
| NUMERIC_VALUE | value, color, visible |
| SLIDER, NUMERIC_INPUT, TEXT_INPUT, SELECT, RADIO_GROUP, CHECKBOX, ROCKER_BUTTON | value, disabled, visible |
| SWITCH, TOGGLE_BUTTON | value, state, disabled, visible |
| MOTOR, PUMP, VALVE, FAN, CONVEYOR, SENSOR, HEATER, CIRCUIT_BREAKER | state, running, alarm, value, color, visible |
| PIPE | flowing, color, visible |
| ICON | color, visible |
| CHART, REALTIME_TREND | value, series, visible (không đổi) |
| IMAGE | src, opacity, visible (không đổi) |

Binding cũ trên property không còn trong danh sách vẫn được giữ và vẫn resolve (không xoá dữ liệu).

## 3. Task theo thứ tự

### FEAT-001 — S2-01 + S2-02: renderer hiển thị đọc giá trị bound (#1, B1, B2)

- [ ] 1. `widget-values.utils.ts`: thêm `DEVICE_ACTIVE_STATES` theo type (VALVE: `open, opened, 1, true, on`; CIRCUIT_BREAKER: `closed, on, 1, true`; mặc định `ACTIVE_STATES`) và `ALARM_STATES = alarm, fault, trip, tripped, error`; test trong `widget-values.utils.test.ts`.
- [ ] 2. `IndustrialWidgets.tsx`: `IndustrialWidget` nhận `value`; `running = isActiveState(value ?? config.running ?? config.state, activeStatesOf(type))`; `alarm = isActiveState(config.alarm) || ALARM_STATES có state`; màu = `config.color` (nếu là chuỗi) ghi đè màu trạng thái, còn lại `alarmColor/runningColor/stoppedColor`; nhãn badge: state chuỗi đã biết → dịch như cũ, `alarm` → `widgets.states.alarm` (key mới), số/bool → `running|stopped`; badge `text-[11px]`. `TankWidget`: `value ?? config.value`, phần trăm theo `min/max` (mặc định 0/100; `max <= min` → 0%), hiện `label` khi có, màu `config.color ?? config.fillColor`, số theo `formatWidgetNumber(…, config.decimals)`. `PipeWidget`: `flowing = isActiveState(config.flowing)`.
- [ ] 3. `IndicatorWidget.tsx`: `config.color` (chuỗi) ghi đè màu hiện tại. `GaugeWidget.tsx`: hiển thị theo `decimals`. `DashboardWidgets.tsx`: `LinearGaugeWidget` đọc `trackColor`, `textColor`, `decimals`; `NumericValueWidget` dùng `config.color` khi không có `textColor`.
- [ ] 4. `ControlWidgets.tsx` (chỉ hiển thị, chưa ghi): `ToggleButtonWidget` nhận `value`, `active = isActiveState(value ?? config.value ?? config.state)`; `SliderWidget` dùng `value ?? config.value`, hiện `label` và nhãn min/max, `disabled` làm mờ; `SwitchWidget`, `CheckboxWidget`, `RadioWidget` dùng `isActiveState`; NUMERIC_INPUT/TEXT_INPUT/SELECT tôn trọng `config.disabled` (mờ).
- [ ] 5. `designer/utils/binding.utils.ts`: thay bảng `byType` theo E12; `defaultBindingProperty` thêm CONVEYOR/SENSOR/HEATER/CIRCUIT_BREAKER → `state`, PIPE → `flowing`, SWITCH/TOGGLE_BUTTON/CHECKBOX/RADIO_GROUP/SELECT/TEXT_INPUT/ROCKER_BUTTON → `value`.
- [ ] 6. i18n `widgets.states.alarm` (vi "Báo động", en "Alarm", zh "报警"). Test mới `widgets/components/widget-bound-values.test.tsx` (render qua `WidgetRenderer` với `values`) + cập nhật/bổ sung `designer/utils/binding.utils.test.ts` (tạo nếu chưa có).
  Files: `designer-web/src/features/widgets/utils/widget-values.utils.ts`, `widget-values.utils.test.ts`, `widgets/components/IndustrialWidgets.tsx`, `IndicatorWidget.tsx`, `GaugeWidget.tsx`, `DashboardWidgets.tsx`, `ControlWidgets.tsx`, `widget-bound-values.test.tsx` (mới), `designer/utils/binding.utils.ts`, `binding.utils.test.ts`, `i18n/locales/{vi,en,zh}.ts`.
  Acceptance: MOTOR bind `state`=1 → màu running, `0` → stopped, `'stopped'` → stopped; bind `alarm`=true → màu alarm + nhãn "Báo động"; VALVE `'open'` → active; CIRCUIT_BREAKER `'closed'` → active; CONVEYOR có `running` trong bindable; TANK min 0 max 200 value 50 → 25% + label hiển thị + bind `color` đổi màu fill; PIPE `flowing`=`'0'` → không chảy, `1` → chảy; LED bind `color` → chấm có màu đó; LINEAR_GAUGE `trackColor` áp vào track; TOGGLE bind `value`=1 → textOn; SLIDER bind 70 → range value 70 + label; CHECKBOX bind 1 → checked; BUTTON bind `text` → nhãn đổi, bind `disabled`=1 → disabled; mọi property trong bảng E12 có ít nhất một renderer đọc (test duyệt bảng).
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets src/features/designer/utils && npm run validate && npm test`.

### FEAT-002 — S2-07: server kiểm quyền + giới hạn ghi runtime (#3, #4). Độc lập với FE.

- [ ] 1. `designer-server/src/modules/runtime/write-limits.ts` (mới): `type WriteLimits = Map<string, { min?: number; max?: number } | null>` (`null` = không giới hạn); `collectWriteLimits(widgets: LegacyWidget[]): WriteLimits` theo E8; `mergeWriteLimits(...)`; `assertWithinWriteLimits(limits, tagId, value)`.
- [ ] 2. `runtime-access.service.ts`: thêm `writeLimits: WriteLimits` vào `RoleView` (tính trong `buildRoleView` từ widget đã lọc); method `writeLimits(viewer): Promise<WriteLimits>` — restricted → từ `view()`; unrestricted → `collectWriteLimits` trên toàn bộ `widgetsByScreen` của release active, cache theo `publicationId` (dùng chung `cache`, key `${publicationId}:*`); không có release → map rỗng. `tagAccess` giữ chữ ký trả về hiện tại.
- [ ] 3. `datasources/runtime-tag-values.controller.ts` `write`: sau kiểm `writableTagIds`, gọi `assertWithinWriteLimits(await this.access.writeLimits(viewer), dto.tagId, dto.value)` trước `writer.write`.
- [ ] 4. Spec: `write-limits.spec.ts` (mới), bổ sung `runtime-access.service.spec.ts`, và `runtime-tag-values.controller.spec.ts` (mới, mock `TagValuesService`, `TagWriteService`, `RuntimeAccessService`).
  Files: `designer-server/src/modules/runtime/write-limits.ts`, `write-limits.spec.ts`, `runtime-access.service.ts`, `runtime-access.service.spec.ts`, `designer-server/src/modules/datasources/runtime-tag-values.controller.ts`, `runtime-tag-values.controller.spec.ts`.
  Acceptance: NUMERIC_INPUT TWO_WAY min 0 max 100 → ghi 150 bị 400, 50 qua; binding scale 10 + max 100 → giới hạn tag 10; 2 widget ghi cùng tag, 1 không khai báo → không giới hạn; action increment `config.max` 10 → 11 bị 400; bool/string không kiểm; viewer `canWrite=false` → 403; tag ngoài `writableTagIds` → 403; SWITCH binding TWO_WAY → tag thuộc `writableTagIds`, chỉ READ → không; RADIO_GROUP/CHECKBOX_GROUP có binding ghi vẫn được đếm; viewer unrestricted vẫn bị kiểm giới hạn. Tag `access=READ` → 403 đã có ở `tag-write.service.spec.ts` (chạy lại, không sửa). DTO/Swagger không đổi.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-server && pnpm test -- runtime write-limits runtime-tag-values tag-write && pnpm build && pnpm exec eslint src/modules/runtime/write-limits.ts src/modules/runtime/runtime-access.service.ts src/modules/datasources/runtime-tag-values.controller.ts`.

### FEAT-003 — S2-03 + S2-04: hạ tầng ghi + an toàn ghi (#3, #4). Sau FEAT-001.

- [ ] 1. Kiểu: `TagWriteValue`, `TagWriter` (E2) và thêm vào `WidgetComponentProps`: `onValueChange?: (value: unknown) => Promise<boolean>`, `writePending?: boolean` (`widgets/types/widget-component.types.ts`).
- [ ] 2. `widgets/utils/binding-write.utils.ts` (mới): `WRITABLE_CONTROL_TYPES`, `findWriteBinding(widget)`, `isBindingWritable(binding)`, `toTagWriteValue(binding, uiValue, currentTagValue)` (E4), `clampWriteValue(config, value)` (min/max/step, E7), `isWithinWriteLimits(config, value)`. Test `binding-write.utils.test.ts`.
- [ ] 3. `widget-actions.utils.ts`: `WriteTagActionConfig` thêm `min?`, `max?`, `confirm?`, `confirmMessage?`; increment clamp, ở biên → `undefined`. Test `widget-actions.utils.test.ts` (mới).
- [ ] 4. Writer hook: `useRuntimeTagWriter` và `useTagWriter` dùng `mutateAsync`, trả `Promise<boolean>`, giữ toast/`onOutdated`. Test `runtime/hooks/useRuntimeData.test.tsx` và `tags/hooks/useTagWriter.test.tsx` (mới; mock service, `renderHookWithProviders`).
- [ ] 5. `WidgetWriteGuardProvider.tsx` (mới, chỉ export component) + `widgets/hooks/useWidgetWriteGuard.ts` (context + hook, `requestWrite({ name, value, confirm, message }) => Promise<boolean>`); `widgets/hooks/useWidgetWrite.ts` (E5). Không có provider → resolve `true`.
- [ ] 6. `WidgetRenderer.tsx`: gọi `useWidgetWrite`/`useWidgetWriteGuard` trước early return; tạo `onValueChange` theo E4 (guard → `toTagWriteValue` → `onWriteTag` → pending/rollback); truyền `value` lạc quan + `writePending`; bỏ CLICK `WRITE_TAG` trùng tag; CLICK `WRITE_TAG` cũng qua guard (E6). `sameRender` không đổi (state cục bộ tự re-render).
- [ ] 7. Dây nối: `RuntimeWidgetCanvas.tsx`, `RuntimePopupDialog.tsx` (prop `onWriteTag`, E3), `RuntimeShell.tsx`, `PreviewPage.tsx` (mount `WidgetWriteGuardProvider`, truyền writer cho popup).
- [ ] 8. Inspector: toggle "Yêu cầu xác nhận" + ô nội dung (`ButtonDesign`, `SwitchDesign`, `InputDesign`, `SelectionControlDesign` trong `WidgetDesignPanel.tsx`; TOGGLE_BUTTON/SLIDER/ROCKER_BUTTON trong `LegacyDesignPanel` của `WidgetPropertyPanel.tsx`); `min/max/step` cho NUMERIC_INPUT (`InputDesign`) và `step` cho SLIDER/ROCKER_BUTTON; `confirm`/`confirmMessage`/`min`/`max` cho action WRITE_TAG (`WidgetActionsPanel.tsx`, min/max chỉ khi mode `increment`). Dùng control inspector có sẵn (`NumberControl`, `TextControl`, `Switch`).
- [ ] 9. i18n: `widgets.write.{confirmTitle, confirmDefault, confirm, cancel, pending}`, `designer.inspector.fields.{requireConfirm, confirmMessage, step}`, `designer.actionsPanel.{writeMin, writeMax, writeConfirm, writeConfirmMessage}`.
  Files: `designer-web/src/features/widgets/types/widget-component.types.ts`, `widgets/utils/binding-write.utils.ts` (+test), `widgets/utils/widget-actions.utils.ts` (+test), `widgets/hooks/useWidgetWrite.ts`, `widgets/hooks/useWidgetWriteGuard.ts`, `widgets/components/WidgetWriteGuardProvider.tsx` (+test), `widgets/components/WidgetRenderer.tsx` (+`WidgetRenderer.test.tsx`), `widgets/components/RuntimeWidgetCanvas.tsx`, `screens/components/RuntimePopupDialog.tsx`, `runtime/hooks/useRuntimeData.ts` (+test), `tags/hooks/useTagWriter.ts` (+test), `runtime/components/RuntimeShell.tsx`, `pages/PreviewPage.tsx`, `designer/components/inspector/WidgetDesignPanel.tsx`, `designer/components/WidgetPropertyPanel.tsx`, `designer/components/WidgetActionsPanel.tsx`, `i18n/locales/{vi,en,zh}.ts`.
  Acceptance: `toTagWriteValue` scale 10 + offset 2: UI 52 → 5; tag number + UI true → 1; tag bool + UI 0 → false; rules → `undefined`; hook writer resolve `false` khi service lỗi và vẫn toast, `onOutdated` khi 409 `RELEASE_OUTDATED`; `confirm:true` → AlertDialog, Huỷ → không gọi `onWriteTag`, Đồng ý → gọi đúng 1 lần; action increment max 10 tại 10 → không ghi, `confirm` trên action → hỏi; ghi lỗi → giá trị hiển thị về giá trị tag; ghi thành công → giữ giá trị mới tới khi snapshot đổi; popup screen ở runtime nhận `onWriteTag`; test WRITE_TAG/disabled cũ trong `WidgetRenderer.test.tsx` vẫn pass.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets src/features/runtime src/features/tags src/features/designer && npm run validate && npm test`.

### FEAT-004 — S2-05a + S2-05b + S2-06: control ghi tag + a11y + inspector cảnh báo (#3, #4, B4). Sau FEAT-003.

- [ ] 1. Bool/lựa chọn (`ControlWidgets.tsx`), chỉ khi có `onValueChange`: SWITCH (`role="switch"`, `aria-checked`), CHECKBOX (`role="checkbox"`, `aria-checked`), TOGGLE_BUTTON (`<Button>`/`button` với `aria-pressed`) click/Space/Enter → ghi `!isActiveState(current)`; RADIO_GROUP/RADIO có options → `role="radiogroup"` + `role="radio"`/`aria-checked`, phím mũi tên đổi lựa chọn, chọn → ghi value option; SELECT runtime → shadcn `Select` (E11). Accessible name từ `config.label`/tên widget; focus ring; `RUNTIME_HIT_TARGET_CLASS` (E10); `aria-busy` + `opacity-70` khi `writePending`; `aria-disabled` khi disabled. Không có `onValueChange` → giữ DOM hiển thị hiện tại.
- [ ] 2. Số/chữ: NUMERIC_INPUT bỏ `readOnly` khi có `onValueChange`, `inputMode="decimal"`, `Enter` → validate (E7, lỗi `role="alert"` key `widgets.write.outOfRange`, `widgets.write.invalidNumber`) → ghi; `Esc`/blur → huỷ về giá trị tag; hiển thị `widgets.write.pending`. TEXT_INPUT: Enter/blur ghi (blur chỉ khi đã sửa), Esc huỷ, tôn trọng `maxLength`. SLIDER: kéo cập nhật cục bộ, ghi một lần khi `pointerup`/`keyup`/`blur` nếu khác giá trị tag; `aria-valuenow/min/max`. ROCKER_BUTTON: hai `Button` −/+ (`aria-label` i18n `widgets.write.decrease|increase`), ghi `clamp(current ± step)`. ButtonWidget `behavior='momentary'` (D7): pointerdown → `pressValue` (mặc định `true`), pointerup/pointercancel/pointerleave/blur/unmount khi đang nhấn → `releaseValue` (mặc định `false`); Space/Enter keydown/keyup tương tự; `aria-pressed`.
- [ ] 3. Inspector `ButtonDesign`: field `behavior` (`click|momentary`), `pressValue`, `releaseValue` (ẩn toggle xác nhận khi momentary, E6).
- [ ] 4. S2-06: `DataBindingPanel.tsx` (menu chế độ) và `inspector/InlineTagBinding.tsx`: disable WRITE/TWO_WAY khi property ≠ `value` hoặc type ∉ `WRITABLE_CONTROL_TYPES` hoặc tag `access` không phải `WRITE`/`READ_WRITE`, kèm lý do (`designer.binding.writeNotSupported`, `designer.binding.tagReadOnly`); binding ghi có `rules`/`format` → hint `designer.binding.writeWithRules`. Binding đã lưu không bị đổi tự động.
  Files: `designer-web/src/features/widgets/components/ControlWidgets.tsx`, `ButtonWidget.tsx`, `widgets/constants/runtime-controls.constants.ts` (mới), `widgets/components/runtime-controls.test.tsx` (mới), `designer/components/inspector/WidgetDesignPanel.tsx`, `designer/components/DataBindingPanel.tsx` (+`DataBindingPanel.test.tsx`), `designer/components/inspector/InlineTagBinding.tsx`, `i18n/locales/{vi,en,zh}.ts`.
  Acceptance: SWITCH TWO_WAY tag bool false → click gọi `onWriteTag(tagId, true)`; tag số 0 → ghi 1; Space trên switch → ghi; RADIO_GROUP chọn "manual" → ghi `'manual'`; SELECT runtime chọn bằng bàn phím → ghi; binding READ → click không ghi; `runtime=false` → không ghi, không có role tương tác mới; NUMERIC_INPUT 150 khi max 100 + Enter → không ghi + alert; 42 + Enter → ghi 42; Esc → không ghi; SLIDER nhiều `change` rồi `pointerup` → ghi đúng 1 lần; ROCKER + tại max → không vượt max; momentary pointerdown ghi true, pointerup ghi false, unmount khi đang nhấn ghi false; control runtime có `RUNTIME_HIT_TARGET_CLASS`; TEXT `text` → WRITE/TWO_WAY disabled; SWITCH `value` + tag READ_WRITE → chọn được; tag READ → disabled.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets/components/runtime-controls.test.tsx src/features/designer/components/DataBindingPanel.test.tsx && npm run validate && npm test`.

### FEAT-005 — S2-08 + follow-up Sprint 1: chất lượng dữ liệu từng widget (#5). Sau FEAT-003.

- [ ] 1. `widgets/constants/live-data.constants.ts` (mới): `STALE_AFTER_MS = 5_000`; `LiveDataStatusBadge.tsx` dùng hằng này và thêm prop tuỳ chọn `onStaleChange?(stale: boolean)` (gọi khi trạng thái đổi, qua `useEffect`).
- [ ] 2. `binding-values.utils.ts`: `widgetDataQuality(widget, snapshot): 'ok' | 'bad' | 'noValue'` (binding đọc READ/TWO_WAY + tag của text template; `bad` khi có quality không bắt đầu bằng `GOOD`, không phân biệt hoa thường; `noValue` khi tag chưa có trong snapshot hoặc `value` null/undefined); widget không bind → `ok`.
- [ ] 3. `widgets/hooks/useLiveDataStale.ts` (context + hook, E9). `RuntimeLiveStatus.tsx` chuyển `onStaleChange`; `RuntimeShell.tsx` giữ state `stale` và bọc canvas + popup trong provider; `PreviewPage.tsx` tương tự với `LiveDataStatusBadge` ở header.
- [ ] 4. `WidgetRenderer.tsx`: khi `runtime`, tính chất lượng (E9), bọc frame trong wrapper có `data-quality`, class, `title`, sr-only, icon. Designer không đổi DOM.
- [ ] 5. i18n `liveData.widgetBadQuality`, `liveData.widgetNoValue`, `liveData.widgetStale` (có `{{seconds}}`).
- [ ] 6. Follow-up Sprint 1 trong `WidgetOperationPanel.tsx`: nút "Mọi role" (xoá hạn chế) hiện khi `widgetAllowedRoleIds(config) !== undefined` bất kể `roles.length`; `rolesQuery.isError` → thông báo lỗi `role="alert"` qua `getErrorMessage(error, t(...))` thay cho "chưa có vai trò". Test trong `WidgetOperationPanel.test.tsx`.
- [ ] 7. Test `RuntimeShell.test.tsx` (mới; mock `../hooks/useRuntimeData`, `../hooks/useRuntimeSession` nếu cần, `@/features/tags/hooks`): `RuntimeLiveStatus` chỉ mount khi project `RUNNING` + có publication, nhận `error`/`partialErrors`; canvas nhận writer; stale → widget có `data-quality="stale"`.
  Files: `designer-web/src/features/widgets/constants/live-data.constants.ts` (mới), `widgets/components/LiveDataStatusBadge.tsx`, `widgets/utils/binding-values.utils.ts` (+test), `widgets/hooks/useLiveDataStale.ts` (mới), `widgets/components/WidgetRenderer.tsx` (+test), `runtime/components/RuntimeLiveStatus.tsx` (+test), `runtime/components/RuntimeShell.tsx`, `runtime/components/RuntimeShell.test.tsx` (mới), `pages/PreviewPage.tsx`, `designer/components/WidgetOperationPanel.tsx` (+test), `i18n/locales/{vi,en,zh}.ts`.
  Acceptance: snapshot quality `Bad` → `data-quality="bad"` + sr-only + `title`; tag thiếu → `noValue`; value null → `noValue`; stale context true → `stale`; widget không bind → không wrapper; `runtime=false` → không đánh dấu; badge gọi `onStaleChange(true)` sau > 5 s (fake timers) và `false` khi có dữ liệu mới; widget còn `allowedRoleIds` cũ khi project không có role → nút xoá hiện và xoá được; roles query lỗi → hiện lỗi, không hiện "chưa có vai trò"; RuntimeShell test pass.
  Verify: `cd /Users/finepro/Workspace/fine-designer/designer-web && npx vitest run src/features/widgets src/features/runtime src/features/designer/components/WidgetOperationPanel.test.tsx && npm run validate && npm test`.

### S2-09 — Kiểm tra tích hợp (vòng fixer, lần 1)

- FE: `cd /Users/finepro/Workspace/fine-designer/designer-web && npm run validate && npm test && npm run build`.
- BE: `cd /Users/finepro/Workspace/fine-designer/designer-server && pnpm test && pnpm build`.
- Ghi kết quả vào `.agents/tasks/widget-sprints/sprint2-verification.md`; `checklist.json` S2-01..S2-09 `done: true`.
- Chưa kiểm được (ghi rõ): ghi PLC thật (cần `opcua-simulator/` + DB đã xác nhận), `pnpm test:e2e`, kiểm tra trình duyệt/touch thật.

## 4. Rủi ro / điểm cần chú ý

- Hook trong `WidgetRenderer` phải đặt trước mọi `return null` (rules-of-hooks; lint sẽ bắt).
- Radix Select/AlertDialog trong jsdom cần polyfill cục bộ trong file test.
- Đổi hành vi người dùng thấy được trong phạm vi: popup screen ghi được (E3); control runtime có binding ghi nay ghi tag thật; widget dữ liệu xấu bị đánh dấu ở runtime; thiết bị hiểu `0`/`'stopped'` là dừng. Ngoài các điểm này, nếu thay đổi nào làm đổi hành vi người dùng thấy → dừng và hỏi.
- Không có migration Sprint 2 (E1). Migration 026 của Sprint 1 vẫn chưa apply (RADIO/CHECKBOX_GROUP vẫn 404 khi lưu trên DB thật cho tới khi apply).
