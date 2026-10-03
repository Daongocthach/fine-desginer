import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ROUTES } from '@/constants/routes'
import { isServerRuntimePath, safeRedirectPath } from '@/features/runtime/utils/runtime-navigation.utils'

/**
 * Navigates to the page the user wanted before being sent to sign in: router
 * state `from`, or `?redirect=` (same-origin path) from the standalone Runtime.
 * Runtime pages are served by the server, so they are opened with a full page load.
 */
export function useRedirectAfterAuth() {
  const navigate = useNavigate()
  const location = useLocation()
  const from =
    safeRedirectPath((location.state as { from?: string } | null)?.from) ??
    safeRedirectPath(new URLSearchParams(location.search).get('redirect'))
  return useCallback(() => {
    if (from && isServerRuntimePath(from)) window.location.assign(from)
    else navigate(from || ROUTES.projects, { replace: true })
  }, [from, navigate])
}
