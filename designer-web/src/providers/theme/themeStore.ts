import { create } from 'zustand'
import { storage, STORAGE_KEYS } from '@/utils/storage'

export type Theme = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

export interface ThemeState {
  /** User preference, persisted. */
  theme: Theme
  /** Current OS color scheme, used when `theme` is `system`. */
  systemTheme: ResolvedTheme
  setTheme: (theme: Theme) => void
  toggleTheme: () => void
  setSystemTheme: (theme: ResolvedTheme) => void
}

export const DARK_SCHEME_QUERY = '(prefers-color-scheme: dark)'

export function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'dark'
  return window.matchMedia(DARK_SCHEME_QUERY).matches ? 'dark' : 'light'
}

function readStoredTheme(): Theme {
  const saved = storage.get(STORAGE_KEYS.theme)
  return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'light'
}

export const selectResolvedTheme = (state: ThemeState): ResolvedTheme =>
  state.theme === 'system' ? state.systemTheme : state.theme

export const useThemeStore = create<ThemeState>()((set, get) => ({
  theme: readStoredTheme(),
  systemTheme: getSystemTheme(),

  setTheme: (theme) => {
    storage.set(STORAGE_KEYS.theme, theme)
    set({ theme })
  },

  toggleTheme: () => get().setTheme(selectResolvedTheme(get()) === 'dark' ? 'light' : 'dark'),

  setSystemTheme: (systemTheme) => set({ systemTheme }),
}))
