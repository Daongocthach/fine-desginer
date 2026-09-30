import { useAuth } from '@/features/auth/use-auth'

/** Connections are global; only ADMIN or `connections.manage` may create, edit or delete them. */
export function useCanManageConnections() {
  const { user } = useAuth()
  return user?.role === 'ADMIN' || Boolean(user?.permissions?.includes('connections.manage'))
}
