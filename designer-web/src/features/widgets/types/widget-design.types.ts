import type { WidgetConfig } from './widget.types'

/** Colour tokens of the widget theme (each maps to `--screen-hmi-<token>`). */
export type HmiThemeColorToken =
  'surface' | 'surfaceMuted' | 'border' | 'borderSubtle' | 'text' | 'textSecondary' | 'textMuted' | 'accent'

export type HmiThemeColors = Partial<Record<HmiThemeColorToken, string>>

/** Project widget theme (project settings); unset parts keep the built-in theme. */
export interface ProjectHmiTheme {
  fontFamily?: string
  /** Corner radius of widgets in px. */
  radius?: number
  light?: HmiThemeColors
  dark?: HmiThemeColors
}

/** Named, reusable look of one widget type; widgets refer to it with `config.styleId`. */
export interface ProjectWidgetStyle {
  id: string
  name: string
  /** Widget type (upper case, e.g. BUTTON). */
  type: string
  config: WidgetConfig
}

/** What the screens of a project share: the widget theme and the named widget styles. */
export interface ProjectDesign {
  hmiTheme?: ProjectHmiTheme | null
  widgetStyles?: ProjectWidgetStyle[]
}
