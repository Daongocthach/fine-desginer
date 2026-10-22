/** Chunk of Monaco, shared by the code editor and the idle preload. */
export const loadMonacoEditor = () => import('../components/MonacoCodeEditor')

let preloaded = false

/**
 * Downloads Monaco once the browser is idle, so opening a file does not wait on it.
 * Runs once per page load; a failed download is retried on open.
 */
export function preloadCodeEditor() {
  if (preloaded || typeof window === 'undefined') return
  preloaded = true
  const run = () => void loadMonacoEditor().catch(() => (preloaded = false))
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 5000 })
  else setTimeout(run, 2000)
}
