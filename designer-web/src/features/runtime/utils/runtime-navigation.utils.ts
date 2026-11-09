import { createContext, useContext } from 'react'
import { paths } from '@/constants/routes'

export type RuntimeScreenPathBuilder = (projectId: string, screenId?: string) => string

/** Paths served by the server (Runtime builds), not by the designer app's router. */
export function isServerRuntimePath(path: string) {
  return path === '/runtime' || path.startsWith('/runtime/')
}

/**
 * Builds the URL path to a runtime screen.
 * In rootMode (dedicated port), navigates to `/<screenId>` or `/`.
 * In legacy mode, navigates to `/runtime/<projectId>/<screenId>` or `/runtime/<projectId>`.
 */
export function runtimeScreenPath(rootMode: boolean, projectId: string, screenId?: string): string {
  if (rootMode) {
    return screenId ? `/${screenId}` : '/'
  }
  return paths.runtime(projectId, screenId)
}

/**
 * Creates a screen path builder bound to rootMode.
 */
export function createRuntimeScreenPath(rootMode: boolean): RuntimeScreenPathBuilder {
  return (projectId: string, screenId?: string) => runtimeScreenPath(rootMode, projectId, screenId)
}

/** React Context for providing runtime screen path builder to child components. */
export const RuntimeScreenPathContext = createContext<RuntimeScreenPathBuilder | null>(null)

/** Hook to consume the runtime screen path builder from context. */
export function useRuntimeScreenPath(): RuntimeScreenPathBuilder | null {
  return useContext(RuntimeScreenPathContext)
}

/** A same-origin path safe to redirect to after signing in (no scheme, host or protocol-relative URL). */
export function safeRedirectPath(value: string | null | undefined): string | null {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null
  try {
    const url = new URL(value, 'http://local.invalid')
    return url.origin === 'http://local.invalid' ? `${url.pathname}${url.search}${url.hash}` : null
  } catch {
    return null
  }
}
