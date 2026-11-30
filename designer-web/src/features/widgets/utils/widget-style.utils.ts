import type { DesignerWidget, ProjectWidgetStyle, WidgetConfig } from '../types'

/**
 * Config keys that make up a widget's look (colours, fills, borders, corners,
 * typography, effects). A named style holds only these; content, data and
 * behaviour (text, bindings, actions…) always stay on the widget.
 */
const STYLE_KEY_PATTERN =
  /^(?:background|fills?|effects|filter|blendMode|opacity|variant|shadow\w*|radius\w*|border\w*|stroke\w*|font\w*|letterSpacing|lineHeight|textShadow|textTransform|textDecoration|align|verticalAlign|underline|strike\w*|color|padding\w*|hmiTheme|iconSize|iconPosition)$|(?:Color|Background|Colors)$/

export function isStyleKey(key: string): boolean {
  return key !== 'styleId' && STYLE_KEY_PATTERN.test(key)
}

export function widgetStyleId(config: WidgetConfig | undefined): string | undefined {
  const id = config?.styleId
  return typeof id === 'string' && id ? id : undefined
}

/** The style a widget refers to, when it exists and is made for the widget's type. */
export function findWidgetStyle(
  widget: Pick<DesignerWidget, 'type' | 'config'>,
  styles: readonly ProjectWidgetStyle[] | undefined,
): ProjectWidgetStyle | undefined {
  const id = widgetStyleId(widget.config)
  if (!id || !styles?.length) return undefined
  const type = widget.type.toUpperCase()
  return styles.find((style) => style.id === id && style.type.toUpperCase() === type)
}

/** Style values under the widget's own config (an unset own value keeps the style's). */
export function resolveStyledConfig(config: WidgetConfig, style: ProjectWidgetStyle | undefined): WidgetConfig {
  if (!style) return config
  const resolved: WidgetConfig = { ...style.config }
  for (const [key, value] of Object.entries(config)) {
    if (value !== undefined) resolved[key] = value
  }
  return resolved
}

/** The widget as drawn: same object when it has no (known) style. */
export function applyWidgetStyles<T extends Pick<DesignerWidget, 'type' | 'config'>>(
  widget: T,
  styles: readonly ProjectWidgetStyle[] | undefined,
): T {
  const style = findWidgetStyle(widget, styles)
  if (!style) return widget
  return { ...widget, config: resolveStyledConfig(widget.config ?? {}, style) }
}

/** Look keys set on the widget itself (what a new style is made of). */
export function captureStyleConfig(config: WidgetConfig): WidgetConfig {
  const captured: WidgetConfig = {}
  for (const [key, value] of Object.entries(config)) {
    if (value !== undefined && isStyleKey(key)) captured[key] = value
  }
  return captured
}

const sameValue = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)

/** Look keys the widget sets differently from its style (its overrides). */
export function styleOverrides(config: WidgetConfig, style: ProjectWidgetStyle): string[] {
  return Object.entries(config)
    .filter(([key, value]) => value !== undefined && isStyleKey(key) && !sameValue(value, style.config[key]))
    .map(([key]) => key)
}

/** Patch that clears the given keys from the widget's own config. */
function clearKeys(keys: Iterable<string>): WidgetConfig {
  const patch: WidgetConfig = {}
  for (const key of keys) patch[key] = undefined
  return patch
}

/** Patch that links the widget to `style`: its own look keys give way to the style's. */
export function linkStylePatch(config: WidgetConfig, style: ProjectWidgetStyle): WidgetConfig {
  return { ...clearKeys(Object.keys(config).filter(isStyleKey)), styleId: style.id }
}

/** Patch that drops the widget's overrides so it shows its style again. */
export function resetOverridesPatch(config: WidgetConfig, style: ProjectWidgetStyle): WidgetConfig {
  return clearKeys(styleOverrides(config, style))
}

/** Patch that unlinks the widget but keeps the look it shows (style values copied onto it). */
export function detachStylePatch(config: WidgetConfig, style: ProjectWidgetStyle | undefined): WidgetConfig {
  const look = style ? captureStyleConfig(resolveStyledConfig(config, style)) : {}
  return { ...look, styleId: undefined }
}

/** The style with the widget's overrides folded in (Update style from this widget). */
export function styleWithOverrides(style: ProjectWidgetStyle, config: WidgetConfig): ProjectWidgetStyle {
  return { ...style, config: { ...style.config, ...captureStyleConfig(config) } }
}

export function newWidgetStyleId(): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2)
  return `style-${random}`
}
