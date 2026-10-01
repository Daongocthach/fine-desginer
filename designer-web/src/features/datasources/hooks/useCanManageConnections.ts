import { PERMISSIONS } from '@/features/auth/constants'
import { usePermission } from '@/features/auth/hooks/usePermission'

/** Connections are global; only ADMIN or `connections.manage` may create, edit or delete them. */
export function useCanManageConnections() {
  return usePermission(PERMISSIONS.connectionsManage)
}
