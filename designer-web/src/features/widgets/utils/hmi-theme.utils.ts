/**
 * Widget's own HMI theme (`config.hmiTheme`, e.g. a dark screen): token → color.
 * Set as `--hmi-*` variables on the widget frame, they replace the colors its
 * renderer draws while none is set (text, surfaces, borders, accent).
 */
export const HMI_THEME_TOKENS = {
  surface: '--hmi-surface',
  surfaceMuted: '--hmi-surface-muted',
  border: '--hmi-border',
  borderSubtle: '--hmi-border-subtle',
  text: '--hmi-text',
  textSecondary: '--hmi-text-secondary',
  textMuted: '--hmi-text-muted',
  accent: '--hmi-accent',
} as const

/** CSS variables of `theme`; unknown tokens and non-string values are ignored. */
export function hmiThemeVars(theme: unknown): Record<string, string> {
  if (!theme || typeof theme !== 'object' || Array.isArray(theme)) return {}
  const vars: Record<string, string> = {}
  for (const [token, variable] of Object.entries(HMI_THEME_TOKENS)) {
    const color = (theme as Record<string, unknown>)[token]
    if (typeof color === 'string' && color.trim()) vars[variable] = color.trim()
  }
  return vars
}
