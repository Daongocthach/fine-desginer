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
 * (flat "-hp" tanks and the template tanks): it hides that liquid so the level shows alone.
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
  /** Outline redrawn over the cover (the flat tanks' border is part of the covered area). */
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

const HP_EMPTY = '#ebebeb'

export const SCADA_TANK_BODIES: Readonly<Record<string, ScadaTankBody>> = {
  'conical-tank': { shape: 'poly', points: [0, 3, 100, 3, 100, 64, 55, 99, 45, 99, 0, 64] },
  'cylindrical-tank': { shape: 'rect', x0: 20, y0: 2, x1: 80, y1: 99 },
  'elevated-tank': { shape: 'poly', points: [20, 10, 50, 1.5, 80, 10, 80, 59, 20, 59] },
  'horizontal-tank': { shape: 'rect', x0: 0.5, y0: 20.5, x1: 99.5, y1: 80.5, rx: 12, ry: 30 },
  'large-conical-tank': { shape: 'poly', points: [14.5, 2, 85.5, 2, 85.5, 74.5, 52.5, 99, 47.5, 99, 14.5, 74.5] },
  'large-cylindrical-tank': { shape: 'rect', x0: 0, y0: 1, x1: 100, y1: 100 },
  'large-stand-cylindrical-tank': { shape: 'rect', x0: 8.5, y0: 1, x1: 91.5, y1: 82 },
  'large-stand-vertical-tank': { shape: 'dome', x0: 8.5, y0: 2.5, x1: 91.5, y1: 83, rx: 8, ry: 11.5 },
  'large-vertical-tank': { shape: 'dome', x0: 0, y0: 0.5, x1: 100, y1: 100, rx: 20, ry: 17 },
  pool: { shape: 'rect', x0: 0, y0: 5, x1: 100, y1: 100 },
  'small-cylindrical-tank': { shape: 'rect', x0: 0.5, y0: 1, x1: 100, y1: 100 },
  'small-spherical-tank': { shape: 'ellipse', cx: 50, cy: 50, rx: 50, ry: 50 },
  'spherical-tank': { shape: 'ellipse', cx: 50, cy: 50, rx: 50, ry: 50 },
  'stand-cylindrical-tank': { shape: 'rect', x0: 0, y0: 1, x1: 100, y1: 83 },
  'stand-horizontal-tank': { shape: 'rect', x0: 0, y0: 10, x1: 100, y1: 70, rx: 10, ry: 30 },
  'stand-vertical-short-tank': { shape: 'dome', x0: 0, y0: 0, x1: 100, y1: 75, rx: 12.5, ry: 14 },
  'stand-vertical-tank': { shape: 'dome', x0: 0, y0: 0, x1: 100, y1: 83, rx: 25, ry: 14 },
  'vertical-short-tank': { shape: 'dome', x0: 0, y0: 0, x1: 100, y1: 100, rx: 12, ry: 19 },
  'vertical-tank': { shape: 'dome', x0: 20, y0: 0.5, x1: 80, y1: 100, rx: 10, ry: 17 },
  'horizontal-tank-hp': {
    shape: 'rect',
    x0: 0,
    y0: 0,
    x1: 100,
    y1: 100,
    rx: 17.4,
    ry: 40.5,
    cover: HP_EMPTY,
    outline: '#000000',
  },
  'pool-hp': { shape: 'rect', x0: 0, y0: 0, x1: 100, y1: 100, rx: 0.6, ry: 1.8, cover: HP_EMPTY, outline: '#000000' },
  'short-vertical-tank-hp': {
    shape: 'rect',
    x0: 0,
    y0: 0,
    x1: 100,
    y1: 100,
    rx: 23.3,
    ry: 20,
    cover: HP_EMPTY,
    outline: '#000000',
  },
  'vertical-tank-hp': {
    shape: 'rect',
    x0: 0,
    y0: 0,
    x1: 100,
    y1: 100,
    rx: 23.3,
    ry: 12,
    cover: HP_EMPTY,
    outline: '#000000',
  },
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
