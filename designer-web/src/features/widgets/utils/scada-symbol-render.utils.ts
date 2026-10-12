/**
 * Loading and drawing of the bundled multi-color SCADA SVG symbols (see scada-svg.utils.ts).
 *
 * The raw SVG files are separate lazy chunks (`?raw` + dynamic import), loaded the first time
 * a symbol needs a recolored or stretched drawing. A symbol without customization keeps using
 * the plain `<img>` URL, so existing screens neither load nor parse anything new. This works the
 * same in the designer and in the runtime build, because both use the same module.
 */
import type { ScadaStretchSpec } from '../constants/scada-stretch.constants'
import type { WidgetConfig } from '../types'
import {
  analyzeScadaSvg,
  applyScadaZoneColors,
  parseScadaSvg,
  prefixSvgIds,
  scadaSvgDataUrl,
  scadaZoneColorValue,
  SCADA_COLOR_ZONES,
  SCADA_ZONE_CONFIG_KEYS,
  sliceScadaSvg,
  type ScadaColorZone,
  type ScadaCrop,
  type ScadaZoneColors,
  type ScadaZoneInfo,
} from './scada-svg.utils'
import type { ScadaPipeGeometry, ScadaStretchPlan } from './scada-stretch.utils'

const RAW_SYMBOLS = import.meta.glob<string>('../../../assets/scada-symbols/*.svg', {
  query: '?raw',
  import: 'default',
})

const LOADER_BY_ID = new Map(
  Object.entries(RAW_SYMBOLS).map(([path, load]) => [path.slice(path.lastIndexOf('/') + 1, -'.svg'.length), load]),
)

export interface ScadaSvgSource {
  id: string
  root: SVGSVGElement
  zones: ScadaZoneInfo[]
}

/** `null` = the symbol has no usable file; missing key = not loaded yet. */
const SOURCES = new Map<string, ScadaSvgSource | null>()
const PENDING = new Map<string, Promise<ScadaSvgSource | null>>()

export function hasScadaSource(id: string): boolean {
  return LOADER_BY_ID.has(id)
}

/** The loaded source of a symbol: `undefined` while it still has to be loaded. */
export function peekScadaSource(id: string): ScadaSvgSource | null | undefined {
  return SOURCES.get(id)
}

export function createScadaSource(id: string, text: string): ScadaSvgSource | null {
  const root = parseScadaSvg(text)
  return root ? { id, root, zones: analyzeScadaSvg(root) } : null
}

/** Loads and parses a symbol once; later calls reuse the result. */
export function loadScadaSource(id: string): Promise<ScadaSvgSource | null> {
  const cached = SOURCES.get(id)
  if (cached !== undefined) return Promise.resolve(cached)
  const pending = PENDING.get(id)
  if (pending) return pending
  const load = LOADER_BY_ID.get(id)
  if (!load) {
    SOURCES.set(id, null)
    return Promise.resolve(null)
  }
  const promise = load()
    .then((text) => createScadaSource(id, text))
    .catch(() => null)
    .then((source) => {
      SOURCES.set(id, source)
      PENDING.delete(id)
      return source
    })
  PENDING.set(id, promise)
  return promise
}

// ------------------------------------------------------------ config

/**
 * Colors of the zones from the widget config. Bound values arrive in the same keys (see
 * WidgetRenderer), so a binding and a static color use one path. A value that is not a plain
 * CSS color is ignored and the next source applies.
 *
 * Order of precedence, lowest first: color of the asset → static color of the widget →
 * valid bound value.
 */
export function readScadaZoneColors(config: WidgetConfig): ScadaZoneColors {
  const colors: ScadaZoneColors = {}
  for (const zone of SCADA_COLOR_ZONES) {
    const color = scadaZoneColorValue(config[SCADA_ZONE_CONFIG_KEYS[zone]])
    if (color) colors[zone] = color
  }
  return colors
}

export function hasZoneColors(colors: ScadaZoneColors): boolean {
  return Object.keys(colors).length > 0
}

/**
 * Bound values of the SCADA colors that are not usable colors, removed, so the static color
 * (or the color of the asset) stays instead of an invalid binding result. `color` is the tint
 * of one-color P&ID symbols; the zone keys color the multi-color symbols.
 */
export function withoutInvalidScadaBindings(bound: WidgetConfig): WidgetConfig {
  let result = bound
  const drop = (key: string) => {
    if (result === bound) result = { ...bound }
    delete result[key]
  }
  if ('color' in bound && (typeof bound.color !== 'string' || !bound.color.trim())) drop('color')
  for (const zone of SCADA_COLOR_ZONES) {
    const key = SCADA_ZONE_CONFIG_KEYS[zone]
    if (key in bound && !scadaZoneColorValue(bound[key])) drop(key)
  }
  return result
}

export function zoneColorsKey(colors: ScadaZoneColors): string {
  return SCADA_COLOR_ZONES.map((zone) => `${zone}:${colors[zone] ?? ''}`).join('|')
}

// ------------------------------------------------------------ drawing

/** Whole symbol with the zone colors applied, as an image URL. Ids are prefixed per instance. */
export function renderColoredSymbol(source: ScadaSvgSource, colors: ScadaZoneColors, idPrefix: string): string {
  const copy = source.root.cloneNode(true) as SVGSVGElement
  applyScadaZoneColors(copy, source.zones, colors)
  prefixSvgIds(copy, idPrefix)
  return scadaSvgDataUrl(new XMLSerializer().serializeToString(copy))
}

/**
 * Whole symbol that fills its box in both directions, like a rectangle: the drawing is
 * stretched instead of letterboxed. Zone colors are applied when given.
 */
export function renderFillSymbol(source: ScadaSvgSource, colors: ScadaZoneColors, idPrefix: string): string {
  const copy = source.root.cloneNode(true) as SVGSVGElement
  applyScadaZoneColors(copy, source.zones, colors)
  prefixSvgIds(copy, idPrefix)
  copy.setAttribute('preserveAspectRatio', 'none')
  return scadaSvgDataUrl(new XMLSerializer().serializeToString(copy))
}

export interface RenderedScadaPiece {
  key: string
  url: string
  flexible: boolean
  /** Share of the free length of a flexible piece. */
  grow: number
  /** Size in px; `length` is 0 for flexible pieces (they fill what is left). */
  length: number
  cross: number
}

function roundPx(value: number): number {
  return Math.round(value * 100) / 100
}

function cropOf(spec: ScadaStretchSpec, from: number, to: number, cross: readonly [number, number]): ScadaCrop {
  return spec.orientation === 'horizontal'
    ? { x: from, y: cross[0], width: to - from, height: cross[1] - cross[0] }
    : { x: cross[0], y: from, width: cross[1] - cross[0], height: to - from }
}

/** One image per piece of a stretch symbol, in order along the axis. */
export function renderStretchPieces(
  source: ScadaSvgSource,
  spec: ScadaStretchSpec,
  plan: ScadaStretchPlan,
  geometry: ScadaPipeGeometry,
  colors: ScadaZoneColors,
  idPrefix: string,
): RenderedScadaPiece[] {
  const colored = source.root.cloneNode(true) as SVGSVGElement
  applyScadaZoneColors(colored, source.zones, colors)
  return plan.items.map((item, index) => {
    const { segment } = item
    // A stretch piece is a one-unit sample from the middle of the piece, drawn stretched.
    const middle = (segment.from + segment.to) / 2
    const crop = item.flexible
      ? cropOf(spec, middle - 0.5, middle + 0.5, segment.cross)
      : cropOf(spec, segment.from, segment.to, segment.cross)
    const horizontal = spec.orientation === 'horizontal'
    const axisSize = item.flexible ? 1 : item.length
    const svg = sliceScadaSvg(colored, {
      crop,
      width: horizontal ? axisSize : item.cross,
      height: horizontal ? item.cross : axisSize,
      stretch: true,
      outlineWidth: spec.constantOutline ? geometry.outlineWidth : undefined,
      idPrefix: `${idPrefix}${index}-`,
    })
    return {
      key: `${index}-${segment.kind}`,
      url: scadaSvgDataUrl(svg),
      flexible: item.flexible,
      grow: item.grow,
      length: roundPx(item.length),
      cross: roundPx(item.cross),
    }
  })
}

export function zoneOriginalColor(source: ScadaSvgSource, zone: ScadaColorZone): string | undefined {
  return source.zones.find((info) => info.zone === zone)?.original
}
