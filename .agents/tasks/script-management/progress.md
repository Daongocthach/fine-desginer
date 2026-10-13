# Progress / working notes (agent)

User asked (2026-10-13): implement ALL phases S1–S5. Work directly, no workflows.

## Architecture facts (verified in code)
- Designer saves widget rows via `PUT /screens/:id/design` (screens.service.saveDesign → prepareDesignActions → widget_actions rows). Then syncDocumentFromWidgets converts rows → ScreenDocument (legacy-converter).
- Runtime + preview render widget ROWS (`snapshot.widgetsByScreen`, DesignerWidget with `actions`), not documents.
- Release check runs on documents; unknown actions (RUN_SCRIPT) go to `node.meta.legacyActions` (not validated). Non-CLICK events on NodeActions would fail manifest event check → converter must only map CLICK.
- Runtime tag writes: TagWriteService rejects tags not in release writableTagIds (collectReferences of documents). Restricted roles: buildRoleView (runtime-access.service) from widget rows via widgetTagReferences → collectReferences.
- widget-actions controller is read-only (legacyWriteGone).
- Variables = tags of INTERNAL datasource; write by name endpoints exist (designer + runtime). No read-by-name yet.

## Decisions
- RUN_SCRIPT config: `{ assetId, function, args?, readTagIds?, writeTagIds? }`. Script `ctx.writeTag` only allowed for tags in `writeTagIds` (declared → counted as release-writable via meta.legacyActions in collectReferences). `readTag` reads from page snapshot; declared readTagIds are subscribed.
- Event config stored in each action's config (`tagIds`, `debounceMs`, `intervalMs`); UI writes same values to every action of the group; runtime uses first action of the group.
- Function existence validated on screen save only for new/changed RUN_SCRIPT actions (so force-saved broken refs don't block screen edits).
- Server auto-migrates `script*` keys on every design save; web normalizes on load/render (old releases keep working through the new engine).
- Implement S3 ScriptHost directly (skip building S1-04 on old per-widget iframe). Imports: rewrite local specifiers to tokens in parent, iframe creates blob URLs in dependency order (instead of import map; blob base can't resolve relatives).
- ScriptHost only when `scriptsEnabled` (RuntimeShell, PreviewPage) — thumbnails/templates use RuntimeWidgetCanvas too.

## Status (2026-10-13, sau khi kiểm tra)
- [x] S2-01 · `report-S2-01.md`
- [x] S1-01 … S1-04 · `report-S1.md`
- [x] S2-02 … S2-04 · `report-S2.md`
- [x] S3-01 … S3-04 · `report-S3.md`
- [x] S4-01 … S4-04 · `report-S4.md` (S4-01 còn kiểm tay gợi ý `ctx.`)
- [x] S5-01 … S5-03 · `report-S5.md`
- Lệnh kiểm tra và kết quả: `verification.md`. Chưa chạy `test:e2e` (cần DB).
