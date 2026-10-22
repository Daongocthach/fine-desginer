export function widgetText(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback
}

export function widgetNumber(value: unknown, fallback: number) {
  return typeof value === 'number' ? value : fallback
}

const ACTIVE_STATES = ['1', 'true', 'on', 'running', 'open', 'active', 'yes']

/**
 * True when a tag/config value means "on". Booleans as is, numbers when not 0,
 * strings (trimmed, any case) in `activeStates` (default `1, true, on, running,
 * open, active, yes`). Everything else, including unknown strings, is "off".
 */
export function isActiveState(value: unknown, activeStates: readonly string[] = ACTIVE_STATES): boolean {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return Number.isFinite(value) && value !== 0
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase()
    return normalized !== '' && activeStates.some((state) => state.toLowerCase() === normalized)
  }
  return false
}

/** Device state strings (any case) that put a device in alarm. */
export const ALARM_STATES: readonly string[] = ['alarm', 'fault', 'trip', 'tripped', 'error']

const SHADOWS: Record<string, string> = {
  sm: '0 1px 2px rgba(15, 23, 42, 0.08), 0 1px 3px rgba(15, 23, 42, 0.06)',
  md: '0 4px 8px -2px rgba(15, 23, 42, 0.10), 0 2px 4px -2px rgba(15, 23, 42, 0.06)',
  lg: '0 12px 24px -6px rgba(15, 23, 42, 0.16), 0 4px 8px -4px rgba(15, 23, 42, 0.08)',
}

/** Box shadow of the widget frame for `config.shadowSize` (`none`, `sm`, `md`, `lg`). */
export function widgetShadow(size: unknown): string | undefined {
  return typeof size === 'string' ? SHADOWS[size] : undefined
}

/** Text style keys shared by text-like widgets (font family, weight, style, spacing). */
export function widgetFontStyle(config: Record<string, unknown>) {
  const isUnderline =
    typeof config.textDecoration === 'string' ? config.textDecoration.includes('underline') : config.underline === true
  const isLineThrough =
    typeof config.textDecoration === 'string'
      ? config.textDecoration.includes('line-through')
      : config.strikethrough === true || config.strike === true
  const decorations = [isUnderline && 'underline', isLineThrough && 'line-through'].filter(Boolean)
  return {
    fontFamily: typeof config.fontFamily === 'string' && config.fontFamily ? config.fontFamily : undefined,
    fontWeight: typeof config.fontWeight === 'number' ? config.fontWeight : undefined,
    fontStyle: config.fontStyle === 'italic' ? ('italic' as const) : undefined,
    textDecoration: decorations.length > 0 ? (decorations.join(' ') as 'underline') : undefined,
    lineHeight: typeof config.lineHeight === 'number' ? config.lineHeight : undefined,
    letterSpacing: typeof config.letterSpacing === 'number' ? config.letterSpacing : undefined,
  }
}

/**
 * Font keys of a control or display widget: size, family, weight and italic
 * (the "basic" typography of the inspector). Only keys that are set override
 * the widget's own defaults.
 */
export function basicFontStyle(config: Record<string, unknown>) {
  const { fontFamily, fontWeight, fontStyle } = widgetFontStyle(config)
  return {
    fontSize: typeof config.fontSize === 'number' ? config.fontSize : undefined,
    fontFamily,
    fontWeight,
    fontStyle,
  }
}

/** Decimals of displayed numbers when a widget sets none. */
export const DEFAULT_VALUE_DECIMALS = 2

/** Decimals a widget asked for (an integer 0–10), else `DEFAULT_VALUE_DECIMALS`. */
export function valueDecimals(decimals: unknown): number {
  return typeof decimals === 'number' && Number.isInteger(decimals) && decimals >= 0 && decimals <= 10
    ? decimals
    : DEFAULT_VALUE_DECIMALS
}

/** A number with a fixed count of decimals (`decimals`, default 2); "-0.00" shows as "0.00". */
export function formatWidgetNumber(value: number, decimals?: unknown): string {
  if (!Number.isFinite(value)) return String(value)
  const text = value.toFixed(valueDecimals(decimals))
  return /^-0(\.0+)?$/.test(text) ? text.slice(1) : text
}

/** Display text of a value: numbers rounded like `formatWidgetNumber`, anything else as text. */
export function formatDisplayValue(value: unknown, decimals?: unknown): string {
  return typeof value === 'number' ? formatWidgetNumber(value, decimals) : String(value)
}
