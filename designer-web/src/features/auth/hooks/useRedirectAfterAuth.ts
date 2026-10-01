import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ROUTES } from '@/constants/routes'

/** Navigates to the page the user wanted before being sent to sign in (router state `from`). */
export function useRedirectAfterAuth() {
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from

  return useCallback(() => navigate(from || ROUTES.projects, { replace: true }), [from, navigate])
}
