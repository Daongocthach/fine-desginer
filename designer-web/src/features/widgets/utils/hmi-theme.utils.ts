import type { CSSProperties } from 'react'
import { isGradientPaint, paintFallbackColor } from '@/common/utils/color-paint.utils'
import type { HmiThemeColorToken, ProjectHmiTheme } from '../types'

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

const GRADIENT_SURFACE_TOKENS = new Set<string>(['surface', 'surfaceMuted', 'accent'])

/** CSS variables of `theme`; unknown tokens and non-string values are ignored. */
export function hmiThemeVars(theme: unknown): Record<string, string> {
  if (!theme || typeof theme !== 'object' || Array.isArray(theme)) return {}
  const vars: Record<string, string> = {}
  for (const [token, variable] of Object.entries(HMI_THEME_TOKENS)) {
    const color = (theme as Record<string, unknown>)[token]
    if (typeof color === 'string' && color.trim()) {
      const trimmed = color.trim()
      if (isGradientPaint(trimmed)) {
        vars[variable] = paintFallbackColor(trimmed)
        if (GRADIENT_SURFACE_TOKENS.has(token)) vars[`${variable}-paint`] = trimmed
      } else {
        vars[variable] = trimmed
      }
    }
  }
  return vars
}

const SCREEN_THEME_VARS: Record<HmiThemeColorToken, string> = {
  surface: '--screen-hmi-surface',
  surfaceMuted: '--screen-hmi-surface-muted',
  border: '--screen-hmi-border',
  borderSubtle: '--screen-hmi-border-subtle',
  text: '--screen-hmi-text',
  textSecondary: '--screen-hmi-text-secondary',
  textMuted: '--screen-hmi-text-muted',
  accent: '--screen-hmi-accent',
}

/**
 * CSS variables of the project widget theme for a screen in `mode`, set on the
 * element that carries `data-hmi-theme` (inline values beat its built-in colours).
 */
export function projectThemeVars(theme: ProjectHmiTheme | null | undefined, mode: 'light' | 'dark'): CSSProperties {
  if (!theme) return {}
  const vars: Record<string, string> = {}
  const colors = theme[mode] ?? {}
  for (const [token, variable] of Object.entries(SCREEN_THEME_VARS)) {
    const color = colors[token as HmiThemeColorToken]
    if (typeof color === 'string' && color.trim()) {
      const trimmed = color.trim()
      if (isGradientPaint(trimmed)) {
        vars[variable] = paintFallbackColor(trimmed)
        if (GRADIENT_SURFACE_TOKENS.has(token)) vars[`${variable}-paint`] = trimmed
      } else {
        vars[variable] = trimmed
      }
    }
  }
  if (typeof theme.fontFamily === 'string' && theme.fontFamily.trim())
    vars['--screen-hmi-font'] = theme.fontFamily.trim()
  if (typeof theme.radius === 'number' && Number.isFinite(theme.radius) && theme.radius >= 0) {
    vars['--screen-hmi-radius'] = `${theme.radius}px`
  }
  return vars as CSSProperties
}
