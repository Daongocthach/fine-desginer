import { ROUTES } from '@/constants/routes'

/** Paths served by the server (Runtime builds), not by the designer app's router. */
export function isServerRuntimePath(path: string) {
  return path === '/runtime' || path.startsWith('/runtime/')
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

/** Designer login page that returns to `path` (used by the standalone Runtime build). */
export function designerLoginUrl(path: string) {
  return `${ROUTES.login}?redirect=${encodeURIComponent(path)}`
}
