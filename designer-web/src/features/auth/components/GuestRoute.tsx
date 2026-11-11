import { useEffect } from 'react'
import { Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { selectIsAuthenticated, useAuthStore } from '@/providers/auth/authStore'
import { useRedirectAfterAuth } from '../hooks/useRedirectAfterAuth'

/**
 * Sign-in and registration pages for visitors only. A signed-in user is sent to
 * the page they asked for, or to the project list, instead of the form. The form
 * stays mounted while a login is in progress so its error message is kept.
 */
export function GuestRoute() {
  const { t } = useTranslation()
  const isAuthenticated = useAuthStore(selectIsAuthenticated)
  const isRestoring = useAuthStore((state) => state.status === 'idle' || state.status === 'restoring')
  const redirectAfterAuth = useRedirectAfterAuth()

  useEffect(() => {
    if (isAuthenticated) redirectAfterAuth()
  }, [isAuthenticated, redirectAfterAuth])

  if (isRestoring || isAuthenticated)
    return (
      <main className="auth-page">
        <p className="auth-status" role="status">
          {t('auth.checkingSession')}
        </p>
      </main>
    )
  return <Outlet />
}
