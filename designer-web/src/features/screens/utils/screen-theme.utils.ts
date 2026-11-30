import type { Screen } from '../types'
import type { ProjectHmiTheme } from '@/features/widgets/types'
export type ScreenTheme = 'light' | 'dark'
/** Project-wide screen look (project settings): screens without their own theme or colour follow it. */
export interface ProjectScreenDefaults {
  screenTheme?: unknown
  screenBackground?: string | null
  /** Project widget theme (colours per mode, font, corners); see `projectThemeVars`. */
  hmiTheme?: ProjectHmiTheme | null
}
const THEME_BACKGROUND: Record<ScreenTheme, string> = { light: '#ffffff', dark: '#0f172a' }
const isDefaultWhite = (color: string) => /^#(?:fff|ffffff)$/i.test(color)
/** The screen's own theme, else the project's; light when neither is set. */
export function screenThemeOf(config?: { theme?: unknown }, project?: ProjectScreenDefaults): ScreenTheme {
  if (config?.theme === 'light' || config?.theme === 'dark') return config.theme
  return project?.screenTheme === 'dark' ? 'dark' : 'light'
}
/**
 * The screen's own colour, else the project background, else the theme's default.
 * Default white (new and legacy screens) counts as no colour of its own.
 */
export function screenBackground(
  screen: Pick<Screen, 'background' | 'config'>,
  project?: ProjectScreenDefaults,
): string {
  const own = screen.background?.trim()
  if (own && !isDefaultWhite(own)) return own
  const projectBackground = project?.screenBackground?.trim()
  if (projectBackground) return projectBackground
  if (screenThemeOf(screen.config, project) === 'dark') return THEME_BACKGROUND.dark
  return own || THEME_BACKGROUND.light
}
