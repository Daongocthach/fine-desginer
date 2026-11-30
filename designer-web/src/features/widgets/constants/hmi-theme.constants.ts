import type { HmiThemeColorToken } from '../types'

/** Built-in widget theme colours per screen mode; mirrors `[data-hmi-theme]` in `styles/globals.css`. */
export const BUILTIN_HMI_THEME: Record<'light' | 'dark', Record<HmiThemeColorToken, string>> = {
  light: {
    surface: '#ffffff',
    surfaceMuted: '#f1f5f9',
    border: '#cbd5e1',
    borderSubtle: '#e2e8f0',
    text: '#0f172a',
    textSecondary: '#334155',
    textMuted: '#64748b',
    accent: '#2563eb',
  },
  dark: {
    surface: '#0f172a',
    surfaceMuted: '#1e293b',
    border: '#475569',
    borderSubtle: '#334155',
    text: '#f1f5f9',
    textSecondary: '#cbd5e1',
    textMuted: '#94a3b8',
    accent: '#60a5fa',
  },
}

/** Built-in widget corner radius in px (`--radius` of `.hmi-theme`). */
export const BUILTIN_HMI_RADIUS = 8

/** Colour tokens offered in project settings, in display order. */
export const EDITABLE_HMI_THEME_TOKENS: readonly HmiThemeColorToken[] = [
  'accent',
  'surface',
  'surfaceMuted',
  'border',
  'text',
  'textMuted',
]
