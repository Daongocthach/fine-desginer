import { useEffect, type PropsWithChildren } from 'react'
import { DARK_SCHEME_QUERY, selectResolvedTheme, useThemeStore } from './themeStore'

/** Follows the OS color scheme and applies the resolved theme to the document root. */
export function ThemeProvider({ children }: PropsWithChildren) {
  const resolvedTheme = useThemeStore(selectResolvedTheme)
  const setSystemTheme = useThemeStore((state) => state.setSystemTheme)

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const mediaQuery = window.matchMedia(DARK_SCHEME_QUERY)
    const handleChange = (event: MediaQueryListEvent) => setSystemTheme(event.matches ? 'dark' : 'light')
    mediaQuery.addEventListener('change', handleChange)
    return () => mediaQuery.removeEventListener('change', handleChange)
  }, [setSystemTheme])

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', resolvedTheme === 'dark')
    root.style.colorScheme = resolvedTheme
  }, [resolvedTheme])

  return children
}
