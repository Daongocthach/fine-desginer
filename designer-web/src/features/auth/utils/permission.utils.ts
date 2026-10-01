import type { User } from '@/types/user.types'
import { ROLES } from '../constants'

/** ADMIN may do everything; other roles need the permission granted to their role. */
export function hasPermission(user: User | null | undefined, permission: string): boolean {
  return user?.role === ROLES.admin || Boolean(user?.permissions?.includes(permission))
}

export function hasAnyPermission(user: User | null | undefined, permissions: readonly string[]): boolean {
  return permissions.some((permission) => hasPermission(user, permission))
}

/** True when the role explicitly grants the permission (used for navigation visibility). */
export function hasGrantedPermission(user: User | null | undefined, permission: string): boolean {
  return Boolean(user?.permissions?.includes(permission))
}
