/**
 * Keys of every value the app keeps in localStorage. Only non-sensitive UI
 * preferences belong here: never store tokens or secrets.
 */
export const STORAGE_KEYS = {
  theme: 'fine_design_theme',
  designerPreferences: 'fine-design:designer-preferences',
  tagWatchCollapsed: (projectId: string) => `fine-design:tag-watch-collapsed:${projectId}`,
  watchedTags: (projectId: string) => `fine-design:watched-tags:${projectId}`,
  /** `quick` (one-step design, default) or `discuss` (plan first). */
  agentMode: 'fine-design:agent-mode',
  /** Widgets copied in the designer; shared by every tab so they can be pasted into another project. */
  designerClipboard: 'fine-design:designer-clipboard',
  presenceClientId: 'fine-design:presence-client-id',
  runtimeLocale: (projectId: string) => `fine-design:runtime-locale:${projectId}`,
  /** `1` when the dashboard sidebar is collapsed to its icon rail. */
  sidebarCollapsed: 'fine-design:sidebar-collapsed',
  /** Time of the last automatic reload after a new build made lazy chunks disappear. */
  staleChunkReloadAt: 'fine-design:stale-chunk-reload-at',
} as const

export const storage = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  set(key: string, value: string): void {
    try {
      localStorage.setItem(key, value)
    } catch {
      // Storage can be blocked in private mode or embedded runtimes.
    }
  },
  remove(key: string): void {
    try {
      localStorage.removeItem(key)
    } catch {
      // Ignore unavailable storage.
    }
  },
}
