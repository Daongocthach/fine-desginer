import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AuthStatusScreen } from './AuthStatusScreen'
import { ROUTES } from '@/constants/routes'
import { selectIsAuthenticated, selectIsAuthLoading, useAuthStore } from '@/providers/auth/authStore'

/** Renders the child routes for a signed-in user; otherwise redirects to sign in, remembering the target. */
export function ProtectedRoute() {
  const { t } = useTranslation()
  const isAuthenticated = useAuthStore(selectIsAuthenticated)
  const isLoading = useAuthStore(selectIsAuthLoading)
  const location = useLocation()

  if (isLoading) return <AuthStatusScreen message={t('auth.checkingSession')} />
  if (!isAuthenticated) return <Navigate to={ROUTES.login} replace state={{ from: location.pathname }} />
  return <Outlet />
}
