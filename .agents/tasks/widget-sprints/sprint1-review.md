# Sprint 1: widget bindings, sample data, palette and catalog fixes

Sprint 1 fixes the widget behaviors behind bugs B1–B12 without changing the schema. Bindings now reach renderers as an effective config. `primaryBindingValue` no longer picks style bindings as the main value. LED/INDICATOR use a shared `isActiveState` truthiness rule. Charts and alarm widgets stop showing made-up data at runtime. The runtime gets a live-data status badge. Palette defaults are fixed (bar chart, RADIO_GROUP instead of RADIO, unchecked CHECKBOX/SWITCH). The operation panel no longer shows fake roles or a dead language select. On the backend, `PUT /screens/:id/design` stops merging catalog defaults, and migration 026 adds RADIO/CHECKBOX_GROUP rows and removes leaked default keys. All ten tasks match the plan, every acceptance case has a regression test, and the recorded verification (516 FE tests, 314 BE tests, both builds, type-check, lint) covers the changed files.

Watch for: when a project has no runtime roles, the operation panel hides the "All roles" button, so a widget still restricted to the old fake role ids cannot be un-restricted (likely). A roles-query error shows the "no roles yet" message. Migration 026 has not been applied, so RADIO/CHECKBOX_GROUP still return 404 on a real DB until it is run. `tsconfig.tsbuildinfo` was rewritten by the build and must stay out of the commit.

**Verdict**: APPROVED

## High-level view

`WidgetRenderer` builds `{...widget.config, ...boundValues}` once and uses it for the renderer, the frame style and `actionEnabled`, so bound `opacity`, `background`, `disabled` and `color` now work without editing each renderer. `resolveWidgetBindingValues` leaves out tags missing from the snapshot, so a loading or disconnected tag never overwrites static config with `undefined` and never hides a widget bound to `visible`. Bound `visible` hides the widget at runtime and fades it (`opacity-40`, `data-bound-hidden`) in the designer. The static `widget.visible === false` short-circuit still runs first.

`primaryBindingValue` now uses a fixed priority list and returns `undefined` when none of those keys is bound, which fixes the TEXT-prints-hex bug. LED/INDICATOR use `isActiveState`, so strings such as `'off'`, `'0'` and `'stopped'` now read as off. Side bindings (an LED bound only to `color`) no longer turn the LED on by accident. This is the intended change listed in plan §5.

At runtime, bar and line charts without a numeric value show an i18n `role="status"` empty state instead of sample series. In the designer they keep the sample and show a "Dữ liệu mẫu" badge. ALARM_LIST without `config.rows` shows "Chưa kết nối nguồn cảnh báo" at runtime. ALARM_INFO shows the sample badge whenever its title or message is a fallback. Both sample components use the shadcn `Badge`.

`RuntimeLiveStatus` places `LiveDataStatusBadge` at the top-left (`fixed left-2 top-2 z-50`) and is mounted only when `liveEnabled`. It does not overlap the session bar on the right or the release notice at the center.

On the backend, `saveDesign` now uses the previous config only when saving a non-default language with the same type. Otherwise it stores the submitted config as is, so keys the user removed stay removed. `POST /widgets` and the agent still merge defaults (D5). The two migration 026 files differ only in quoting and `::jsonb` casts. Both use `ON CONFLICT (type)` upserts against the `type` primary key plus idempotent `-`/`jsonb_set` updates, and neither touches `widgets.config`.

The operation panel now shows only real runtime roles. With no roles it shows a hint and hides the role controls, including the "All roles" clear button. That is where the one functional gap sits.

<details>
<summary>Issues (5)</summary>

1. **Stale role restriction can't be cleared** — with no runtime roles, `WidgetOperationPanel` hides the "All roles" button, so a widget whose `config.access.allowedRoleIds` still holds the old fake ids (`viewer`/`operator`/`supervisor`) stays hidden at runtime with no way to clear it. Show the clear action whenever `widgetAllowedRoleIds(config) !== undefined`, regardless of `roles.length`. (likely, non-blocking)
2. **Roles-query error reads as "no roles"** — a failed `useRuntimeRoles` request shows `designer.operation.noRuntimeRoles` instead of an error. Branch on `rolesQuery.isError` (as `WidgetAccessSection` does with `getErrorMessage`). (confirmed, non-blocking)
3. **RuntimeShell wiring untested** — `RuntimeLiveStatus.test.tsx` tests the component alone. Nothing asserts that `RuntimeShell` mounts it only when `liveEnabled` and passes the query error and partial errors. Add a shell-level test in a later sprint. (confirmed, non-blocking)
4. **Unrelated formatting churn in `screens.service.ts`** — running prettier reflowed three blocks unrelated to S1-08 (background sync, legacy widget map, `previousRoot` check). The changes are behavior-neutral but add noise to the diff. Keep or revert by hand before committing. (confirmed, cosmetic)
5. **`tsconfig.tsbuildinfo` modified** — rewritten as a side effect of `npm run build`. Plan §2 forbids editing it, so leave it out of the commit. (confirmed, non-blocking)

</details>

<details>
<summary>Details</summary>

### Effective config and bound visibility in `WidgetRenderer`

```text
widget.visible === false ──► null (static, unchanged)
boundValues = resolveWidgetBindingValues(widget, values)   // only tags present in snapshot
  ├─ 'visible' bound & !isActiveState → runtime: null | designer: wrap opacity-40 + data-bound-hidden
  ├─ effectiveConfig = {...config, ...boundValues}; disabled → isActiveState(bound.disabled)
  ├─ renderer gets effectiveWidget (LinkedCode text branch: {...effectiveConfig, text, label})
  ├─ actionEnabled reads effectiveConfig.disabled
  └─ frame style (background/border/opacity/shadow/flip) reads effectiveConfig
```

A tag whose value is `null` resolves `visible` to hidden (D3). The renderers checked for type confusion (`RadioWidget`, `CheckboxWidget` via `optionList`) guard array-shaped keys, so a scalar bound to `options` falls back safely.

### Role list in `WidgetOperationPanel`

`DEFAULT_ROLES` used to be the only role list for projects without runtime roles. Unticking one of those fake roles saved `allowedRoleIds` with ids that match no real role, and the runtime access rule then hides the widget from everyone. The old panel always showed a "Mọi role" button that cleared the restriction. The new panel renders that button only when `roles.length > 0`, so a widget saved in that state has no recovery path in the UI. `WidgetAccessSection` is not mounted anywhere, so it does not provide one. The branch `!rolesQuery.isLoading && roles.length === 0` also catches the error state and shows the "no roles yet" hint for a failed request.

### Save path and catalog migration

`canonicalBase` stays `{}` for default-language saves and for new widgets on any language. The specs cover all three cases: a TEXT whose removed `color` stays removed with `#f8fafc` defaults present, a RADIO accepted against an active row, and a 404 for a type without one. The DB currently has CHART `chartType: "line"`, which the migration flips to `bar`. That value only reaches `POST /widgets` and the agent. Until 026 is applied, saving RADIO or CHECKBOX_GROUP still returns 404, as the verification file states.

### Test coverage

All required acceptance cases have regression tests. `primaryBindingValue` is tested with color-only, visible-only, mixed and checked bindings. LED truthiness is tested with all 13 values from the plan. `WidgetRenderer` has tests for the TEXT color binding, `disabled` blocking WRITE_TAG and still allowing `'off'`, `visible` hide/fade/show, TANK 30%, and frame opacity. Further tests cover chart and alarm runtime/designer modes, the three `LiveDataStatusBadge` states, palette shape plus DB-type coverage plus the localized CHECKBOX label, the operation panel with no roles and with real roles, SCADA leaked-color handling (`#f8fafc` in any case, Lucide unaffected), and RADIO/CHECKBOX_GROUP in the legacy converter.

Not tested: `RuntimeShell` mounting `RuntimeLiveStatus`, the roles-query error state, clearing a stale restriction with no roles, and a frontend render of a saved `RADIO` screen. The type remains in the registry, and only the backend converter test covers it.

</details>

<details>
<summary>File map</summary>

- `designer-web/src/features/widgets/utils/widget-values.utils.ts`: `isActiveState`.
- `designer-web/src/features/widgets/utils/binding-values.utils.ts`: primary-value priority list, no `Object.values` fallback.
- `designer-web/src/features/widgets/components/WidgetRenderer.tsx`: effective config, bound visible/disabled.
- `designer-web/src/features/widgets/components/IndicatorWidget.tsx`: `isActiveState`.
- `designer-web/src/features/widgets/components/{BarChartWidget,LineChartWidget,DataWidgets}.tsx`, `SampleData.tsx` (new): runtime empty states, sample badge.
- `designer-web/src/features/widgets/components/DashboardWidgets.tsx`, `utils/scada-symbols.utils.ts`: SCADA leaked-color handling.
- `designer-web/src/features/runtime/components/RuntimeLiveStatus.tsx` (new), `RuntimeShell.tsx`: live status overlay.
- `designer-web/src/features/designer/constants/palette.constants.ts`: CHART bar, RADIO_GROUP, CHECKBOX/SWITCH defaults.
- `designer-web/src/features/designer/components/WidgetOperationPanel.tsx`: real roles only, language select removed, i18n.
- `designer-web/src/i18n/locales/{vi,en,zh}.ts`: `designer.operation.*`, `widgets.noData`, `widgets.sampleData`, `widgets.alarmList.noSource`, CHECKBOX label.
- `designer-server/src/modules/screens/screens.service.ts`: no default merge on design save, plus prettier reflow.
- `designer-server/src/hmi-core/builtins.ts`: RADIO, CHECKBOX_GROUP legacy native/input types.
- `database/migrations/026_…sql`, `designer-server/prisma/migrations/20261010000000_…/migration.sql`: catalog rows and default cleanup (not applied).
- `database/README.md`, `database/docs/database-schema.md`: 026 line, default-merge note.
- Tests: `WidgetRenderer.test.tsx`, `sample-data.test.tsx`, `IndicatorWidget.test.tsx`, `widget-values.utils.test.ts`, `binding-values.utils.test.ts`, `widget-fallbacks.test.tsx`, `RuntimeLiveStatus.test.tsx`, `palette.constants.test.ts`, `WidgetOperationPanel.test.tsx`, `WidgetPropertyPanel.test.tsx`, `screens.service.spec.ts`, `legacy-converter.spec.ts`.
- `designer-web/tsconfig.tsbuildinfo`: build side effect.

Full diff: `git diff` in `/Users/finepro/Workspace/fine-designer`.

</details>
