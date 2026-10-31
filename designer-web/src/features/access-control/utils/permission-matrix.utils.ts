import { ROLES } from '@/features/auth/constants'
import type { User } from '@/types/user.types'

/**
 * Whether the signed-in user may switch a permission of a role on or off.
 * Same rule as the server (AccessControlService): ADMIN keeps every
 * permission; others cannot change their own role and only grant permissions
 * they hold.
 */
export function canTogglePermission(
  actor: Pick<User, 'role' | 'permissions'> | null | undefined,
  roleCode: string,
  permissionCode: string,
  granted: boolean,
): boolean {
  if (!actor || roleCode === ROLES.admin) return false
  if (actor.role === ROLES.admin) return true
  if (roleCode === actor.role) return false
  return granted || (actor.permissions ?? []).includes(permissionCode)
}
