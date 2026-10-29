/**
 * Keys of every value the app keeps in localStorage. Only non-sensitive UI
 * preferences belong here: never store tokens or secrets.
 */
export const STORAGE_KEYS = {
  theme: 'fine_designer_theme',
  designerPreferences: 'fine-designer:designer-preferences',
  tagWatchCollapsed: (projectId: string) => `fine-designer:tag-watch-collapsed:${projectId}`,
  watchedTags: (projectId: string) => `fine-designer:watched-tags:${projectId}`,
  /** `quick` (one-step design, default) or `discuss` (plan first). */
  agentMode: 'fine-designer:agent-mode',
  /** Widgets copied in the designer; shared by every tab so they can be pasted into another project. */
  designerClipboard: 'fine-designer:designer-clipboard',
  presenceClientId: 'fine-designer:presence-client-id',
  runtimeLocale: (projectId: string) => `fine-designer:runtime-locale:${projectId}`,
  /** `1` when the dashboard sidebar is collapsed to its icon rail. */
  sidebarCollapsed: 'fine-designer:sidebar-collapsed',
  /** Time of the last automatic reload after a new build made lazy chunks disappear. */
  staleChunkReloadAt: 'fine-designer:stale-chunk-reload-at',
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
