import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../use-auth'

interface AdminRouteProps {
  permissions: string[]
}

export default function AdminRoute({ permissions }: AdminRouteProps) {
  const { user } = useAuth()
  const allowed = permissions.some((permission) => user?.permissions?.includes(permission))
  return allowed ? <Outlet /> : <Navigate to="/projects" replace />
}
