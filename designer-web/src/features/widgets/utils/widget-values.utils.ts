export function widgetText(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback
}

export function widgetNumber(value: unknown, fallback: number) {
  return typeof value === 'number' ? value : fallback
}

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
  return {
    fontFamily: typeof config.fontFamily === 'string' && config.fontFamily ? config.fontFamily : undefined,
    fontWeight: typeof config.fontWeight === 'number' ? config.fontWeight : undefined,
    fontStyle: config.fontStyle === 'italic' ? ('italic' as const) : undefined,
    lineHeight: typeof config.lineHeight === 'number' ? config.lineHeight : undefined,
    letterSpacing: typeof config.letterSpacing === 'number' ? config.letterSpacing : undefined,
  }
}

/** A number with a fixed count of decimals when `decimals` is a valid integer, else unchanged. */
export function formatWidgetNumber(value: number, decimals: unknown): string {
  return typeof decimals === 'number' && Number.isInteger(decimals) && decimals >= 0 && decimals <= 10
    ? value.toFixed(decimals)
    : String(value)
}
