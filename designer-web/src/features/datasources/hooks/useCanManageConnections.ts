import { ROLES } from '@/features/auth/constants'
import { useProject } from '@/features/projects/hooks/useProjects'
import { useAuthStore } from '@/providers/auth/authStore'

/**
 * Connections belong to the project: members with EDIT or ADMIN access may
 * create, edit or delete them. OPERATOR accounts stay read-only, as on the
 * server (ProjectAccessGuard). UX only; the server enforces it.
 */
export function useCanManageConnections(projectId: string) {
  const role = useAuthStore((state) => state.user?.role)
  const { data } = useProject(projectId)
  if (role === ROLES.operator) return false
  return data?.accessPermission === 'EDIT' || data?.accessPermission === 'ADMIN'
}
