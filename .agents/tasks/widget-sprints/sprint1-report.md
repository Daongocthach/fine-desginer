# Báo cáo Sprint 1 — Làm cho đúng

Trạng thái: 10/10 task (S1-01..S1-10) đã làm xong, review **APPROVED** (`sprint1-review.json`). Chưa stage, chưa commit. Migration 026 **chưa apply** vào DB nào.

## 1. Task đã làm

| ID | Nội dung |
| --- | --- |
| S1-01 | Thêm `isActiveState()` (D3). `primaryBindingValue` chỉ lấy `value,text,active,state,checked,running,open`, bỏ fallback `Object.values()[0]` → TEXT bind `color` không còn in mã màu. LED/INDICATOR dùng `isActiveState` (`'off'`, `'0'`, `'stopped'` = tắt). |
| S1-02 | `WidgetRenderer` dùng effective config `{...config, ...boundValues}` cho renderer, frame style và `actionEnabled`. `visible` bound = false: runtime ẩn, designer mờ (`opacity-40`, `data-bound-hidden`). `disabled` bound khoá action. |
| S1-03 | CHART/REALTIME_TREND ở runtime không có dữ liệu → "Chưa có dữ liệu"; designer giữ dữ liệu mẫu + nhãn "Dữ liệu mẫu". ALARM_LIST runtime không có `rows` → "Chưa kết nối nguồn cảnh báo"; ALARM_INFO có nhãn mẫu khi dùng fallback. Component mới `SampleData.tsx`. |
| S1-04 | `RuntimeLiveStatus` (góc trái trên) bọc `LiveDataStatusBadge`, gắn trong `RuntimeShell` khi `liveEnabled`. |
| S1-05 | Palette: CHART `chartType:'bar'`; RADIO → RADIO_GROUP; CHECKBOX 160×40 `{label:'Option', value:false}`; SWITCH `value:false`; nhãn CHECKBOX "Tuỳ chọn"/"Option"/"选项". Type RADIO vẫn giữ trong registry cho màn hình cũ. |
| S1-06 | `WidgetOperationPanel`: bỏ `DEFAULT_ROLES` giả, bỏ select Ngôn ngữ chết, bỏ icon `GripVertical`, nhãn sự kiện mặc định qua i18n, mọi chuỗi qua `t()`. |
| S1-07 | Migration 026 (2 bản: `database/` và Prisma): upsert RADIO, CHECKBOX_GROUP; xoá key rò/chết khỏi `default_config` (TEXT.color, ICON.icon/color, TAG_TABLE.pageSize, DATETIME.format, REALTIME_TREND.refreshRateMs, ALARM_LIST.showAcknowledged); CHECKBOX default mới; CHART `bar`. Idempotent, không đụng bảng `widgets`. Cập nhật `database/README.md`, `database-schema.md` §2.8. |
| S1-08 | `saveDesign` (`PUT /screens/:id/design`) ngừng merge `definition.defaultConfig`; chỉ dùng config cũ khi lưu ở ngôn ngữ không mặc định cùng type. `POST /widgets` và agent vẫn merge (D5). `builtins.ts`: thêm RADIO, CHECKBOX_GROUP vào legacy native/input types. |
| S1-09 | ICON SCADA bỏ qua màu rò `#f8fafc` (không phân biệt hoa thường); Lucide không bị ảnh hưởng. |
| S1-10 | Chạy kiểm tra tích hợp (mục 3); `checklist.json` S1-01..S1-10 = `done: true`. |

## 2. File thay đổi (theo `git status --short`)

Sửa (26):
- `database/README.md`, `database/docs/database-schema.md`
- `designer-server/src/hmi-core/builtins.ts`, `legacy-converter.spec.ts`
- `designer-server/src/modules/screens/screens.service.ts`, `screens.service.spec.ts`
- `designer-web/src/features/designer/components/WidgetOperationPanel.tsx`, `WidgetPropertyPanel.test.tsx`
- `designer-web/src/features/designer/constants/palette.constants.ts`
- `designer-web/src/features/runtime/components/RuntimeShell.tsx`
- `designer-web/src/features/widgets/components/`: `BarChartWidget.tsx`, `LineChartWidget.tsx`, `DashboardWidgets.tsx`, `DataWidgets.tsx`, `IndicatorWidget.tsx`, `WidgetRenderer.tsx`, `WidgetRenderer.test.tsx`, `widget-fallbacks.test.tsx`
- `designer-web/src/features/widgets/utils/`: `binding-values.utils.ts`, `binding-values.utils.test.ts`, `scada-symbols.utils.ts`, `widget-values.utils.ts`
- `designer-web/src/i18n/locales/{vi,en,zh}.ts`
- `designer-web/tsconfig.tsbuildinfo` (tác dụng phụ của `npm run build`, **không đưa vào commit**)

Mới:
- `database/migrations/026_widget_catalog_radio_and_default_cleanup.sql`
- `designer-server/prisma/migrations/20261010000000_widget_catalog_radio_and_default_cleanup/migration.sql`
- `designer-web/src/features/runtime/components/RuntimeLiveStatus.tsx`, `RuntimeLiveStatus.test.tsx`
- `designer-web/src/features/widgets/components/SampleData.tsx`, `sample-data.test.tsx`, `IndicatorWidget.test.tsx`
- `designer-web/src/features/widgets/utils/widget-values.utils.test.ts`
- `designer-web/src/features/designer/components/WidgetOperationPanel.test.tsx`
- `designer-web/src/features/designer/constants/palette.constants.test.ts`

`git diff --stat` (file đã track): 26 file, +593 / −205.

## 3. Lệnh đã chạy và kết quả (theo `sprint1-verification.md`)

designer-web:
- `npx vitest run src/features/widgets` → 11 file, 140 test pass.
- `npx vitest run src/features/designer src/features/runtime src/features/widgets` → 49 file, 387 test pass.
- `npm test` → 74 file, 516 test pass.
- `npm run validate` → type-check pass, lint pass (0 warning); **format:check fail** ở 2 file không thuộc Sprint 1 (`DesignerWorkspace.tsx`, `widget-styles.test.tsx`, từ commit `207baeb` của người dùng). Mọi file Sprint 1 đã qua prettier.
- `npm run build` → pass (chỉ cảnh báo chunk > 500 kB đã biết).

designer-server:
- `pnpm test -- screens.service legacy-converter` → 2 suite, 21 test pass.
- `pnpm test` → 37 suite, 314 test pass.
- `pnpm build` → pass.
- `pnpm exec eslint` trên 4 file đã sửa → pass.
- `pnpm exec prisma validate` → schema hợp lệ.
- `diff` 2 file migration 026 → chỉ khác quote và `::jsonb`.

Chưa chạy: `prisma migrate`/deploy/seed/reset (bị cấm); `pnpm test:e2e` (không có DB local đã xác nhận); kiểm tra giao diện bằng trình duyệt.

## 4. Migration

| File | Trạng thái |
| --- | --- |
| `database/migrations/026_widget_catalog_radio_and_default_cleanup.sql` | **chưa apply** |
| `designer-server/prisma/migrations/20261010000000_widget_catalog_radio_and_default_cleanup/migration.sql` | **chưa apply** |

Trước khi apply, lưu RADIO/CHECKBOX_GROUP trên DB thật vẫn trả 404. `schema.prisma` không đổi; không thêm cột.

## 5. Hoãn / ngoài phạm vi

- Không thêm `OPC_UA_DASHBOARD` vào migration (không tạo được từ FE).
- CHECKBOX_GROUP chưa vào palette (Sprint 3).
- Không link tới trang cài đặt role runtime (chưa có route).
- Từng renderer chưa đọc effective config/bound value một cách đầy đủ (Sprint 2).
- Không migrate `widgets.config` đã lưu; picker màu ICON SCADA trong inspector vẫn có thể hiện `#f8fafc` (chỉ vá renderer).
- Alarm backend, historian: hoãn ngoài 4 sprint (D15).

## 6. Rủi ro / việc còn mở (từ review)

1. Khi dự án chưa có runtime role, panel ẩn nút "Mọi role" → widget đã lưu `allowedRoleIds` giả (`viewer`/`operator`/`supervisor`) không gỡ được hạn chế qua UI (khả năng cao, không chặn).
2. Lỗi query roles hiển thị thành "chưa có vai trò" thay vì thông báo lỗi.
3. Chưa có test ở mức `RuntimeShell` cho việc gắn `RuntimeLiveStatus`.
4. Prettier reflow 3 khối không liên quan trong `screens.service.ts` (không đổi hành vi).
5. `tsconfig.tsbuildinfo` bị build ghi lại — loại khỏi commit.
6. Effective config làm binding phụ trước đây bị bỏ qua (ví dụ LED bind `color`) nay có tác dụng — hành vi mong muốn.
7. Client gọi `PUT /screens/:id/design` với config thiếu sẽ không còn nhận default DB (trong repo chỉ FE dùng).

## 7. Sprint 2 nên làm (theo `plan.md`)

Mục tiêu "Làm cho dùng được": widget phản ứng với tag, control ghi tag an toàn, thấy chất lượng dữ liệu từng widget.

- S2-01: renderer thiết bị/TANK/LED/gauge đọc effective config + `isActiveState` với `activeStates` theo type.
- S2-02: control (TOGGLE, SLIDER, SWITCH, CHECKBOX, RADIO, BUTTON) đọc giá trị bound.
- S2-03: hạ tầng ghi (`onWriteTag` trả Promise, `binding-write.utils`).
- S2-04: an toàn ghi — xác nhận (`WidgetWriteGuardProvider`), giới hạn, pending/rollback (D8, D9).
- S2-05a/b: control bool/lựa chọn và số/chữ ghi tag; push button momentary (D6, D7).
- S2-06: inspector cảnh báo chế độ ghi không hợp lệ.
- S2-07: server kiểm quyền + `writeLimits` khi ghi runtime.
- S2-08: chất lượng dữ liệu từng widget, `onStaleChange`/`data-live-stale` (D10).
- S2-09: kiểm tra tích hợp Sprint 2.

Nên gộp vào Sprint 2: sửa issue 1–2 của mục 6 (hiện nút gỡ hạn chế role khi `allowedRoleIds` có giá trị; nhánh lỗi cho `rolesQuery.isError`) và test `RuntimeShell` (issue 3, liên quan S2-08).
