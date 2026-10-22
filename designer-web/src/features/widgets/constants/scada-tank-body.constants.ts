/**
 * Inside of the tank symbols, where the liquid of the level is drawn (ScadaTankLiquid). In
 * percent of each drawing's viewBox, measured on the bundled SVG files:
 *
 * - `rect`    box with optionally rounded corners (`rx` % of the width, `ry` % of the height);
 * - `dome`    box whose top corners are rounded (vertical tanks with a domed roof);
 * - `ellipse` sphere (center and radii);
 * - `poly`    outline points (conical bottoms, pointed roofs).
 *
 * `cover` is the color of the empty part for drawings that paint a fixed liquid of their own
 * (the template tanks): it hides that liquid so the level shows alone.
 */
/**
 * Large digital readout of the decorative template tanks (center y and width in % of the
 * viewBox), drawn like the panel of the original artwork; their level shows in % by default.
 */
export interface ScadaTankReadout {
  y: number
  width: number
}

interface ScadaTankBodyExtras {
  cover?: string
  /** Outline redrawn over the cover (when the drawing's border is part of the covered area). */
  outline?: string
  readout?: ScadaTankReadout
  /** Show the scale unless turned off (the artwork's own staff is under the cover). */
  scale?: boolean
}

export type ScadaTankBody = ScadaTankBodyExtras &
  (
    | { shape: 'rect' | 'dome'; x0: number; y0: number; x1: number; y1: number; rx?: number; ry?: number }
    | { shape: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
    | { shape: 'poly'; points: readonly number[] }
  )

export const SCADA_TANK_BODIES: Readonly<Record<string, ScadaTankBody>> = {
  'template-water-tank': {
    shape: 'rect',
    x0: 22.9,
    y0: 20.5,
    x1: 77.1,
    y1: 84.3,
    rx: 4.3,
    ry: 3.2,
    cover: '#e2e8f0',
    readout: { y: 33, width: 40 },
  },
  'template-raw-water-basin': {
    shape: 'rect',
    x0: 15.2,
    y0: 21.5,
    x1: 80.8,
    y1: 89.2,
    rx: 1.6,
    ry: 1.5,
    cover: '#1e293b',
    readout: { y: 40, width: 44 },
    scale: true,
  },
}

/** Display of the level on the tank. */
export type ScadaLevelDisplay = 'none' | 'percent' | 'value'

export const SCADA_LEVEL_DISPLAYS: readonly ScadaLevelDisplay[] = ['none', 'percent', 'value']

/** Config keys of the liquid drawn in the tank body (the level keys are in scada-tank-level.utils). */
export const SCADA_TANK_KEYS = {
  /** Draw the liquid in the tank body (default: on for tanks without a sight glass). */
  body: 'scadaLevelBody',
  wave: 'scadaLevelWave',
  opacity: 'scadaLevelOpacity',
  high: 'scadaLevelHigh',
  low: 'scadaLevelLow',
  highColor: 'scadaLevelHighColor',
  lowColor: 'scadaLevelLowColor',
  trend: 'scadaLevelTrend',
  display: 'scadaLevelDisplay',
  unit: 'scadaLevelUnit',
  decimals: 'scadaLevelDecimals',
  scale: 'scadaLevelScale',
  /** Name shown above the digital readout of the template tanks (e.g. LT-101). */
  title: 'scadaLevelTitle',
} as const

export const SCADA_TANK_DEFAULTS = {
  color: '#1EC1F4',
  highColor: '#ef4444',
  lowColor: '#f59e0b',
  /** Opacity of the liquid over a metal tank (drawings with a cover are opaque). */
  opacity: 0.6,
}

/** How long the rising/falling arrow stays after the level last moved. */
export const SCADA_TREND_HOLD_MS = 5000
