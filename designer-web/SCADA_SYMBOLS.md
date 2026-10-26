# SCADA symbols

The ICON widget with `iconSet: 'scada'` draws one of five equipment symbols made for FINE Designer
(`src/assets/scada-symbols/template-*.svg`, listed in `scada-symbols.constants.ts`):

| id | Equipment | viewBox |
| --- | --- | --- |
| `template-motor-pump` | Motor pump (bơm) | 360×210 |
| `template-motor` | Electric motor (động cơ) | 300×200 |
| `template-valve` | Valve (van) | 240×200 |
| `template-water-tank` | Water tank (bồn nước sạch), with level | 280×370 |
| `template-raw-water-basin` | Raw water basin (bể nước thô), with level | 250×260 |

Pipes are flexible pipes (`iconSet: 'pipe'`, `flex-pipe.constants.ts`) and meters are dial gauges
(`iconSet: 'gauge'`), both drawn in code at the frame size.

The third-party library (ThingsBoard 3d/flat, FUXA P&ID) was removed. Saved widgets that still use
one of its ids are converted on read by `migrateLegacyScadaSymbol` (web and server): pumps and
compressors → motor pump, motors → motor, valves → valve, pools → raw water basin, tanks and
separators → water tank, pipes and connectors → flexible pipe of the matching shape, meters and
scales → classic dial. Any other id stays and is drawn as a dashed placeholder showing the id.

## Config keys (`widget.config`)

| Key | Type | Meaning |
| --- | --- | --- |
| `scadaColorPrimary` / `scadaColorSecondary` / `scadaColorOutline` / `scadaColorStatus` | CSS color | Color of a zone. Unset = color of the asset. |
| `scadaResizeMode` | `'keepRatio' \| 'free'` | Unset = free frame. `keepRatio`: corner handles keep the proportions. |

### Level (tanks)

| Key | Meaning |
| --- | --- |
| `scadaLevel`, `scadaLevelMin`, `scadaLevelMax` | Level value (bindable) and its range. |
| `scadaLevelColor`, `scadaLevelMs` | Liquid color and transition time. |
| `iconLevelProperty` | Widgets converted from the old TANK widget read their level from this property (usually `value`). |
| `scadaTankTitle` | Name of the tank (e.g. from the label of a converted TANK widget). |
| `scadaLevelBody`, `scadaLevelWave`, `scadaLevelOpacity` | Liquid drawn in the tank body, wave, opacity. |
| `scadaLevelHigh`, `scadaLevelLow`, `scadaLevelHighColor`, `scadaLevelLowColor` | High/low marks and their colors. |
| `scadaLevelTrend`, `scadaLevelDisplay` (`none`/`percent`/`value`), `scadaLevelUnit`, `scadaLevelDecimals`, `scadaLevelScale`, `scadaLevelTitle` | Readout of the level. |

Source: `src/features/widgets/utils/scada-tank-level.utils.ts`, `src/features/widgets/constants/scada-tank-body.constants.ts`.

### Animation

| Key | Meaning |
| --- | --- |
| `animMode` | `auto`, `condition` (runs while `animActive` is true) or `off`; unset = off. |
| `animActive` | Bound condition of the `condition` mode. |
| `animEffect` | `spin`, `pulse`, `vibrate`, `bubbles`, `fill`, `drain`. |
| `animColor`, `animSpeed` | Color and speed factor (1 = normal). |
| `animX`, `animY`, `animW`, `animH` | Area of the effect, in percent of the drawing (`spin`, `bubbles`, `fill`, `drain`). |

Source: `src/features/widgets/constants/scada-animation.constants.ts`, `ScadaAnimationLayer.tsx`.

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
  for a drawing made only of lines the lines.
- `secondary`: other light and mid gray fills (flanges, bases, hubs).
- `outline`: dark and mid gray strokes, dark line fills.
- Translucent fills (< 0.85 opacity), faint strokes (< 0.3), gradients, highlights, masks and
  clip paths are never recolored, so shading and depth stay. `status` exists in the model but no
  bundled symbol has a status layer.
