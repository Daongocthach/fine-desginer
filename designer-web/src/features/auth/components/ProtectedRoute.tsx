import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../use-auth'

export default function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading)
    return (
      <main className="auth-page">
        <p className="auth-status">Đang kiểm tra phiên đăng nhập...</p>
      </main>
    )
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <Outlet />
}
