# Sprint 1 — Verification (iteration 1)

`sprint1-review.json` did not exist, so this was the first iteration: S1-01..S1-10 implemented from scratch on top of HEAD `e1f3a88` (working tree had no code changes before the run). Nothing was staged or committed.

## Commands run and results

designer-web (`cd designer-web`):

| Command | Result |
| --- | --- |
| `npx prettier --write <only changed/new FE files>` | ok |
| `npx vitest run src/features/widgets` | 11 files, 140 tests passed |
| `npx vitest run src/features/designer src/features/runtime src/features/widgets` | 49 files, 387 tests passed |
| `npx vitest run src/features/widgets/components/widget-fallbacks.test.tsx` | 11 tests passed |
| `npm run validate` | type-check passed, lint passed (0 warnings), **format:check failed on 2 files not touched by this sprint**: `src/features/designer/components/DesignerWorkspace.tsx`, `src/features/widgets/components/widget-styles.test.tsx` (unmodified in the working tree, last changed in user commit `207baeb`; left as is, out of scope). Every file changed in Sprint 1 passes prettier. |
| `npm test` | 74 files, 516 tests passed |
| `npm run build` | passed (known >500 kB chunk warning only). Side effect: `tsc -b` rewrote tracked `designer-web/tsconfig.tsbuildinfo`; not reverted (no git restore allowed). |

designer-server (`cd designer-server`):

| Command | Result |
| --- | --- |
| `pnpm test -- screens.service legacy-converter` | 2 suites, 21 tests passed |
| `pnpm test` (full) | 37 suites, 314 tests passed |
| `pnpm build` | passed |
| `pnpm exec eslint src/modules/screens/screens.service.ts src/modules/screens/screens.service.spec.ts src/hmi-core/builtins.ts src/hmi-core/legacy-converter.spec.ts` | passed |
| `pnpm exec prettier --write src/modules/screens/screens.service.ts src/modules/screens/screens.service.spec.ts` | ok (`builtins.ts` / `legacy-converter.spec.ts` are not prettier-formatted at HEAD either; kept their compact style) |
| `pnpm exec prisma validate` | schema valid |
| `diff database/migrations/026_… prisma/migrations/20261010000000_…/migration.sql` | only identifier quoting and `::jsonb` casts differ |

Not run: `prisma migrate` / `deploy` / seed / reset (forbidden). `pnpm test:e2e` not run (no confirmed local DB). **Migration 026 is NOT applied** to any database; until it is, saving RADIO/CHECKBOX_GROUP on a real DB still returns 404. Not visually verified (no browser tool in this run).

## What changed per task

- S1-01: `isActiveState(value, activeStates?)` in `widget-values.utils.ts` (D3). `primaryBindingValue` uses `value,text,active,state,checked,running,open` only, returns `undefined` otherwise (D4). `IndicatorWidget` (LED/INDICATOR) uses `isActiveState`. Tests: `widget-values.utils.test.ts`, `binding-values.utils.test.ts`, `IndicatorWidget.test.tsx`.
- S1-02: `WidgetRenderer` builds `effectiveConfig = {...widget.config, ...boundValues}` for renderers and the frame style; bound `visible` falsy → `null` at runtime, `opacity-40` + `data-bound-hidden` wrapper in designer; bound `disabled` → `config.disabled = isActiveState(...)` and click actions blocked. `sameRender` unchanged. Tests in `WidgetRenderer.test.tsx` (TEXT color-only binding shows text in that color, disabled blocks WRITE_TAG, visible hide/fade, TANK value 30 %, bound opacity).
- S1-03: `SampleData.tsx` (`SampleDataBadge`, `ChartNoData`). CHART / REALTIME_TREND: runtime without a live value → `role="status"` "Chưa có dữ liệu", no series; designer → sample + "Dữ liệu mẫu" badge. ALARM_LIST: runtime without `config.rows` → "Chưa kết nối nguồn cảnh báo"; designer → sample rows + badge. ALARM_INFO: badge when title or message falls back. i18n keys `widgets.noData`, `widgets.sampleData`, `widgets.alarmList.noSource` (vi/en/zh). Test: `sample-data.test.tsx`.
- S1-04: `RuntimeLiveStatus` (fixed `left-2 top-2 z-50`) wraps `LiveDataStatusBadge`; rendered in `RuntimeShell` when `liveEnabled`. Test: `RuntimeLiveStatus.test.tsx`.
- S1-05: palette CHART `chartType:'bar'`; RADIO item replaced by RADIO_GROUP (260×48, auto/manual); CHECKBOX 160×40 `{label:'Option', value:false}`; SWITCH `value:false`; `widgets.defaults.CHECKBOX.label` = Tuỳ chọn / Option / 选项. RADIO type still in registry/types/renderer. Test: `palette.constants.test.ts` (incl. every palette type has an active DB row per migrations 003/007/012/016/018/026).
- S1-06: `WidgetOperationPanel`: no `DEFAULT_ROLES`; no roles → message (`designer.operation.noRuntimeRoles` + hint, no link since no route exists), hidden while loading; language select, `useProjectLanguages`, `GripVertical` removed; default event label `designer.operation.noEvent`; all visible strings via `t()`. `WidgetPropertyPanel.test.tsx` updated (language section intentionally removed). New `WidgetOperationPanel.test.tsx`.
- S1-07: migrations `database/migrations/026_widget_catalog_radio_and_default_cleanup.sql` and `designer-server/prisma/migrations/20261010000000_widget_catalog_radio_and_default_cleanup/migration.sql`: upsert RADIO and CHECKBOX_GROUP (no OPC_UA_DASHBOARD, per plan); remove `TEXT.color`, `ICON.icon/color`, `TAG_TABLE.pageSize`, `DATETIME.format`, `REALTIME_TREND.refreshRateMs`, `ALARM_LIST.showAcknowledged`; CHECKBOX default `{"label":"Option","value":false}` width 160; CHART `chartType` = `bar`. Keeps `PUSH_BUTTON.confirm`, `NUMERIC_INPUT.step`, `REALTIME_TREND.timeWindowSeconds`. `widgets` table untouched. Idempotent (ON CONFLICT upsert, `-` / `jsonb_set` / fixed values). Docs: `database/README.md` (026 line), `database/docs/database-schema.md` §2.8 note.
- S1-08: `screens.service.ts` `saveDesign` no longer merges `definition.defaultConfig`; base is the previous config only when editing a non-default language with the same type (default-language saves store the submitted config as is). Active-definition 404 check and size fallback unchanged. `widgets.service.ts` unchanged (D5). `builtins.ts`: RADIO, CHECKBOX_GROUP added to `LEGACY_NATIVE_TYPES` and `LEGACY_INPUT_TYPES`. Specs: existing save test now expects `config: {}` (defaults no longer injected); new tests "saves the submitted config as is … RADIO is accepted" and "rejects a widget type without an active catalog row"; `legacy-converter.spec.ts` RADIO/CHECKBOX_GROUP → no `UNKNOWN_TYPE`, valid document. No e2e spec asserted the default merge.
- S1-09: `LEGACY_SCADA_ICON_LEAKED_COLOR` + `scadaTintColor()` in `scada-symbols.utils.ts`; `IconWidget` SCADA tint ignores `#f8fafc` (any case). Tests in `widget-fallbacks.test.tsx` (Lucide `#f8fafc` still applied).
- S1-10: all commands above; `checklist.json` S1-01..S1-10 set `done: true`.

## Known limits / risks

- Effective config means previously ignored bindings (e.g. LED bound to `color`) now take effect — intended (plan §5).
- Clients calling `PUT /screens/:id/design` with partial configs no longer get DB defaults; in-repo only the FE uses it.
- The inspector color picker of SCADA icons may still show the leaked `#f8fafc` value (only the renderer was patched, per S1-09).
