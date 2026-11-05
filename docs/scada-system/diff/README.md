# SCADA pixel comparison

All 12 content screens improve after the sidebar mapping corrections. Sidebar mismatch (x < 260, full 1080px height) is now 0.050–0.107%; overall mismatch is 0.039–1.690%. Login and standalone master layouts are outside these comparisons; every content page includes its master widgets.

The before columns below are the saved report/PNGs immediately before this sidebar change (`sidebar-before.json`), rather than the first numeric-text correction round (`before.json`).

| Screen | Overall before | Overall after | Sidebar before | Sidebar after |
| --- | ---: | ---: | ---: | ---: |
| Workshop 9 | 0.653% | 0.400% | 1.915% | 0.050% |
| Aluminium Casting | 1.056% | 0.604% | 3.307% | 0.075% |
| AC Set 1 | 1.178% | 0.674% | 3.339% | 0.107% |
| AC Set 2 | 1.182% | 0.678% | 3.339% | 0.107% |
| AC Set 3 | 1.018% | 0.514% | 3.338% | 0.106% |
| AC Set 4 | 0.477% | 0.039% | 3.339% | 0.107% |
| AC Set 5 | 0.479% | 0.041% | 3.339% | 0.107% |
| Sandcore | 2.199% | 1.690% | 1.940% | 0.075% |
| SC Set 1 | 1.623% | 1.044% | 1.972% | 0.106% |
| SC Set 2 | 1.699% | 0.961% | 1.972% | 0.106% |
| SC Set 3 | 1.602% | 1.022% | 1.970% | 0.105% |
| SC Set 4 | 1.599% | 1.020% | 1.972% | 0.106% |

## Method

Run `cd designer-server && npx tsx scripts/scada-pages/visual-diff.ts` with the harness on 5191, Designer preview on 4173, backend uploads available through the preview proxy, and the local SCADA database configured. Fresh reference and Designer renders use the same Chromium context, a 1920×1080 viewport and device scale 1. The tool loads saved documents through DocumentsService, projects their widget configurations, and lifts page widgets above master widgets exactly as composeMasterWidgets does. It does not apply the editor-only 60% underlay opacity. The page document supplies the screen background.

Mismatch counts pixels whose RGB root-mean-square distance exceeds 25.5 (0.1 normalized). Alpha is flattened onto white. This metric includes antialiasing differences; it does not suppress them like pixelmatch. Regions are connected components of occupied 16px tiles, ranked by mismatched pixel count. DOM attribution samples nine points per region using elementsFromPoint; widget attribution lists intersecting document geometry. These are diagnostic candidates, not proof of causation.

`before.json` preserves the first numeric-text run; `sidebar-before.json` preserves this task’s baseline. `report.json` includes `sidebarMismatchPercent` and is the final run. PNGs correspond to the final run. All final renders have no broken images or JavaScript page errors.

## Fixes

- Sidebar buttons are traversed as composed transparent frames: SVG assets, left labels and right SOON labels retain their DOM geometry. Opacity is accumulated through ancestors (including dimmed rows at 0.44).
- Computed borders are measured on every side, ignoring zero-width, transparent, none and hidden borders. Uniform borders use the native frame; partial/nonuniform borders become measured thin RECTANGLE strips. Border-only containers are retained even when their top border is absent.
- Sharp inset shadows used for active accents become strips using the computed offset and color. Removed the hard-coded orange stripe from page overlays.
- Corner radius uses the maximum only when all four corners are rounded; otherwise it is zero. Rasterized SVGs preserve their source appearance.
- Added frame unit tests for borderless rows, partial/uniform borders, corner policy, inset accents, text opacity and sidebar traversal. All four script test suites pass (14 tests); server typecheck and scoped ESLint pass.

- Corrected native TEXT origins from DOM Range font bounds to CSS line-box origins. This fixes the large numeric labels on both AC and Sandcore pages without page-specific offsets.
- Adapted capture's evaluate adapter to the current extractor, which already invokes its serialized browser function. The former adapter invoked the result again and prevented reseeding.
- Added unit coverage for text geometry, mismatch thresholds/regions, and runtime master composition.

## Remaining renderer gaps

- Sidebar residuals are mostly the rounded clipping of inset accent strips and raster/text antialiasing. Thin rectangle strips approximate those curved accent ends. The native frame still only supports a single radius, so asymmetric corners use zero. No remaining rectangular outlines are introduced for borderless rows.
- The same renderer uses `widgetShadow(config.shadowSize)` presets. Accepting an explicit CSS box-shadow would reproduce the original glow and inset shadows.
- `designer-web/src/features/widgets/components/controls/SelectWidget.tsx`: the static select preview has a fixed ChevronDown icon and spacing. Configurable arrow styling and source padding would improve this match.
- DOM pseudo-elements are not extracted by `designer-server/src/modules/designer-agent/web-import/extract.ts`. Emitting their geometry and styles would preserve decorative accents. This is an importer gap rather than a renderer limitation.

No product source files changed. The local SCADA project was reseeded twice and the final 12-page comparison has no broken images or JavaScript page errors; no commit or deployment was performed.
