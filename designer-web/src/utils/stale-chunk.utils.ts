import { STORAGE_KEYS, storage } from './storage'

/** Minimum gap between automatic reloads, so a truly missing chunk cannot cause a reload loop. */
const RELOAD_GUARD_MS = 30_000

const CHUNK_ERROR_PATTERN =
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i

/**
 * True when a lazy page chunk could not be loaded. This happens when a tab was
 * opened before a new build replaced `dist/assets` with differently hashed files.
 */
export function isChunkLoadError(error: unknown): boolean {
  return error instanceof Error && CHUNK_ERROR_PATTERN.test(error.message)
}

/** Reloads the page to pick up the new build. Returns false when a reload was already tried recently. */
export function reloadForStaleChunk(): boolean {
  const lastReload = Number(storage.get(STORAGE_KEYS.staleChunkReloadAt) ?? 0)
  if (Date.now() - lastReload < RELOAD_GUARD_MS) return false
  storage.set(STORAGE_KEYS.staleChunkReloadAt, String(Date.now()))
  window.location.reload()
  return true
}
