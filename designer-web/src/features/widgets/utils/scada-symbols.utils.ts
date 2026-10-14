import { DEFAULT_SCADA_SYMBOL, SCADA_SYMBOLS, type ScadaSymbol } from '../constants/scada-symbols.constants'
import { SCADA_SYMBOL_ZONES } from '../constants/scada-symbol-zones.constants'
import type { WidgetConfig } from '../types'
import { SCADA_COLOR_ZONES, type ScadaColorZone } from './scada-svg.utils'

/**
 * Asset URLs of the bundled SCADA symbols. `?url` makes Vite emit each SVG as
 * a hashed file in both the designer and the runtime build (no hotlinking,
 * nothing inlined in the JS bundle).
 */
const SYMBOL_URLS = import.meta.glob<string>('../../../assets/scada-symbols/*.svg', {
  query: '?url',
  import: 'default',
  eager: true,
})

const URL_BY_ID = new Map(
  Object.entries(SYMBOL_URLS).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -'.svg'.length), url]),
)
const SYMBOL_BY_ID = new Map(SCADA_SYMBOLS.map((symbol) => [symbol.id, symbol]))

/**
 * Icon sets of the ICON widget: Lucide glyphs (tintable), SCADA symbols (fixed
 * colors), SVG code (built-in presets or code written by the user) or flexible
 * pipes drawn at the frame size with an animated flow.
 */
export type IconSet = 'lucide' | 'scada' | 'svg' | 'pipe' | 'gauge'

export function iconSetOf(config: WidgetConfig): IconSet {
  return config.iconSet === 'scada' ||
    config.iconSet === 'svg' ||
    config.iconSet === 'pipe' ||
    config.iconSet === 'gauge'
    ? config.iconSet
    : 'lucide'
}

export function scadaSymbol(id: unknown): ScadaSymbol | undefined {
  return typeof id === 'string' ? SYMBOL_BY_ID.get(id) : undefined
}

export function scadaSymbolUrl(id: unknown): string | undefined {
  return typeof id === 'string' ? URL_BY_ID.get(id) : undefined
}

/** P&ID line symbols are one color and follow the widget color; the others keep their own colors. */
export function scadaSymbolTintable(id: unknown): boolean {
  return scadaSymbol(id)?.style === 'pid'
}

export const DEFAULT_SCADA_TINT = '#334155'

/**
 * Legacy ICON `color` default of the DB catalog (dark theme). Old design saves
 * merged it into every ICON, so on a SCADA symbol it means "no color chosen".
 */
export const LEGACY_SCADA_ICON_LEAKED_COLOR = '#f8fafc'

/** Tint of a one-color SCADA symbol: the widget color, or the default when unset or the leaked legacy color. */
export function scadaTintColor(color: unknown): string {
  return typeof color === 'string' && color && color.trim().toLowerCase() !== LEGACY_SCADA_ICON_LEAKED_COLOR
    ? color
    : DEFAULT_SCADA_TINT
}

/** CSS that draws a one-color symbol as a mask filled with `color` (keeps the aspect ratio). */
export function scadaMaskStyle(url: string, color: string) {
  const mask = `url("${url}") center / contain no-repeat`
  return { backgroundColor: color, mask, WebkitMask: mask }
}

/** Height that keeps the symbol's aspect ratio for `width`. */
export function scadaSymbolHeight(id: unknown, width: number): number {
  const symbol = scadaSymbol(id) ?? scadaSymbol(DEFAULT_SCADA_SYMBOL)
  if (!symbol || symbol.width <= 0) return width
  return Math.max(8, Math.round((width * symbol.height) / symbol.width))
}

/** Color zones a multi-color symbol supports, in display order (none for P&ID and unknown symbols). */
export function scadaSymbolZones(id: unknown): ScadaColorZone[] {
  const zones = typeof id === 'string' ? SCADA_SYMBOL_ZONES[id] : undefined
  return zones ? SCADA_COLOR_ZONES.filter((zone) => zones[zone] !== undefined) : []
}

/** Color of a zone in the original asset (what "restore original" brings back). */
export function scadaZoneOriginalColor(id: unknown, zone: ScadaColorZone): string | undefined {
  return typeof id === 'string' ? SCADA_SYMBOL_ZONES[id]?.[zone] : undefined
}
