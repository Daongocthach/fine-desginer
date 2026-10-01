import { Navigate, Outlet } from 'react-router-dom'
import { ROUTES } from '@/constants/routes'
import { useAnyPermission } from '../hooks/usePermission'

interface PermissionRouteProps {
  /** The user needs at least one of these permissions (ADMIN always passes). */
  permissions: readonly string[]
}

export function PermissionRoute({ permissions }: PermissionRouteProps) {
  const allowed = useAnyPermission(permissions)
  return allowed ? <Outlet /> : <Navigate to={ROUTES.projects} replace />
}
