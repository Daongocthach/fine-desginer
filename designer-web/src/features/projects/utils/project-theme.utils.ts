import type { HmiThemeColors, HmiThemeColorToken, ProjectHmiTheme } from '@/features/widgets/types'

const TOKENS: readonly HmiThemeColorToken[] = [
  'surface',
  'surfaceMuted',
  'border',
  'borderSubtle',
  'text',
  'textSecondary',
  'textMuted',
  'accent',
]

/** Widget theme as edited in project settings: every field a string, empty = built-in. */
export interface HmiThemeFormValues {
  fontFamily: string
  radius: string
  light: Record<HmiThemeColorToken, string>
  dark: Record<HmiThemeColorToken, string>
}

function colorsForm(colors: HmiThemeColors | undefined): Record<HmiThemeColorToken, string> {
  return Object.fromEntries(TOKENS.map((token) => [token, colors?.[token] ?? ''])) as Record<HmiThemeColorToken, string>
}

function colorsPayload(colors: Partial<Record<HmiThemeColorToken, string>>): HmiThemeColors | undefined {
  const result: HmiThemeColors = {}
  for (const token of TOKENS) {
    const color = colors[token]?.trim()
    if (color) result[token] = color
  }
  return Object.keys(result).length ? result : undefined
}

export function toHmiThemeFormValues(theme: ProjectHmiTheme | null | undefined): HmiThemeFormValues {
  return {
    fontFamily: theme?.fontFamily ?? '',
    radius: typeof theme?.radius === 'number' ? String(theme.radius) : '',
    light: colorsForm(theme?.light),
    dark: colorsForm(theme?.dark),
  }
}

/** Theme to save; null when nothing differs from the built-in theme. */
export function toHmiThemePayload(values: HmiThemeFormValues): ProjectHmiTheme | null {
  const theme: ProjectHmiTheme = {}
  if (values.fontFamily.trim()) theme.fontFamily = values.fontFamily.trim()
  const radius = Number(values.radius)
  if (values.radius.trim() && Number.isFinite(radius)) theme.radius = radius
  const light = colorsPayload(values.light)
  const dark = colorsPayload(values.dark)
  if (light) theme.light = light
  if (dark) theme.dark = dark
  return Object.keys(theme).length ? theme : null
}
