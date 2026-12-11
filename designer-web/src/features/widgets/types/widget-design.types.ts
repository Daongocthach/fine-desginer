/** Project widget theme (project settings); unset parts keep the built-in theme. */
export interface ProjectHmiTheme {
  fontFamily?: string
  /** Corner radius of widgets in px. */
  radius?: number
  light?: HmiThemeColors
  dark?: HmiThemeColors
}

/** What the screens of a project share: the widget theme, and whether the runtime simulates. */
export interface ProjectDesign {
  hmiTheme?: ProjectHmiTheme | null
  /** Simulation runs on the runtime (3D conveyors without a speed tag); absent: off. */
  runtimeSimulation?: boolean
}

/** Colour tokens of the widget theme (each maps to `--screen-hmi-<token>`). */
export type HmiThemeColorToken =
  'surface' | 'surfaceMuted' | 'border' | 'borderSubtle' | 'text' | 'textSecondary' | 'textMuted' | 'accent'

export type HmiThemeColors = Partial<Record<HmiThemeColorToken, string>>
