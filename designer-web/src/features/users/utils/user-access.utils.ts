import { ROLES } from '@/features/auth/constants'
import type { AccessRole } from '@/features/access-control'
import type { User } from '@/types/user.types'

/**
 * Role codes the signed-in user may assign, and whose accounts they may edit or
 * delete. Same rule as the server (UsersService): system ADMINs manage every
 * role; others only roles other than ADMIN whose permissions they all hold
 * (the permissions of their own role).
 */
export function manageableRoleCodes(actor: Pick<User, 'role'> | null | undefined, roles: readonly AccessRole[]) {
  if (!actor) return new Set<string>()
  if (actor.role === ROLES.admin) return new Set(roles.map((role) => role.code))
  const granted = new Set(roles.find((role) => role.code === actor.role)?.permissionIds ?? [])
  return new Set(
    roles
      .filter((role) => role.code !== ROLES.admin && role.permissionIds.every((id) => granted.has(id)))
      .map((role) => role.code),
  )
}
