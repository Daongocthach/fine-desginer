# SCADA symbols: colors and smart resize

Applies to the multi-color symbols (`3d` and `flat`) of the ICON widget with `iconSet: 'scada'`.
One-color P&ID symbols (`pid-*`) keep their old behavior: `config.color` tints them, and the
binding property `color` still works.

## Config keys (`widget.config`)

| Key | Type | Meaning |
| --- | --- | --- |
| `scadaColorPrimary` / `scadaColorSecondary` / `scadaColorOutline` / `scadaColorStatus` | CSS color | Color of a zone. Unset = color of the asset. |
| `scadaResizeMode` | `'keepRatio' \| 'free' \| 'stretch'` | Unset = old behavior (free frame, image contained). `keepRatio`: corner handles keep the proportions. `stretch`: smart resize of a straight pipe or connector. |
| `pipeThickness` | px | Thickness of the pipe body (stretch mode). |
| `pipeCapSize` | px | Size of the connector across the pipe. Unset = follows the thickness. |
| `pipeOutlineWidth` | px | Outline width, constant while the pipe is scaled. Default 1.5. |

Zone keys are plain config keys, so a binding on `scadaColorPrimary` (etc.) is resolved by the
existing binding code (rules, `strictData` quality handling) and merged over the static value.

### Color priority (lowest first)

1. Color of the asset.
2. Static color of the widget (`scadaColor*`).
3. Bound value, only if it is a plain CSS color. An unusable bound value (no rule matched, not a
   color, bad quality in strict mode) is ignored and the previous level stays.

Zones available per symbol are listed in `src/features/widgets/constants/scada-symbol-zones.constants.ts`
(generated, checked by `scada-svg.utils.test.ts`; regenerate with
`UPDATE_SCADA_ZONES=1 npx vitest run src/features/widgets/utils/scada-svg.utils.test.ts`).

Zones are decided per symbol from its visible paints:

- `primary`: colored body fills; else white fills; else the most used light gray (tanks);
  for a drawing made only of lines (connectors) the lines.
- `secondary`: other light and mid gray fills (flanges, bases, hubs).
- `outline`: dark and mid gray strokes, dark line fills.
- Translucent fills (< 0.85 opacity), faint strokes (< 0.3), gradients, highlights, masks and
  clip paths are never recolored, so shading and depth stay. `status` exists in the model but no
  bundled symbol has a visible status layer (the alarm and liquid layers are hidden in the assets).

## Smart resize of pipes

Symbols in `scada-stretch.constants.ts` (6 straight pipes, 4 broken pipes, 4 connectors).

- **Length** is the long side of the widget frame (`width` of a horizontal pipe, `height` of a
  vertical one). It is the only size the canvas handles change. Nothing else is stored for it.
- **Thickness, connector size, outline width** are config. The short side of the frame follows
  them when they are edited in the Inspector. The renderer centers the pipe in the frame and never
  stretches it, so a frame that does not match only adds empty space.
- The drawing is cut into pieces along its axis. Connectors, border corners and the torn break of
  a broken pipe are fixed pieces; only the uniform body piece grows (a 1-unit sample of the
  original, so gradient and soft border stay exact). Fixed pieces are laid out with CSS flex, so the
  canvas shows the new length while dragging without rebuilding any image.
- Minimum length = fixed pieces + 4 px per stretch piece.
- Canvas: horizontal pipes show the left/right handles, vertical pipes the top/bottom handles. The
  drag is projected on the pipe's own axis (rotation) at any zoom; the opposite end stays put. Grid
  snap applies to the length. Smart alignment guides are not used during this drag. In a
  multi-selection resize, the length follows the scale and the thickness is never scaled.
- One drag is one undo step (the canvas commits a single geometry patch on pointer up).

## Not covered

- Elbows, tees and crosses (3D and flat) support colors and proportional resize only; their
  branch lengths are not adjustable.
- Drain pipes (`*-drain-pipe`) and other asymmetric symbols: colors only.
- Width/height fields of the Layout section still accept any size; `keepRatio` is enforced by the
  canvas corner handles, and a stretch pipe ignores a mismatching short side.
- The viewBox margins of existing symbols are not normalized, so screens saved before stay as
  they were. Only stretch pipes use tight crops.
