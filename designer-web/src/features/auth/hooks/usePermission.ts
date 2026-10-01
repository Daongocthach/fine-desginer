import { useAuthStore } from '@/providers/auth/authStore'
import { hasAnyPermission, hasPermission } from '../utils/permission.utils'

/** Whether the signed-in user may use `permission` (ADMIN always may). */
export function usePermission(permission: string): boolean {
  return useAuthStore((state) => hasPermission(state.user, permission))
}

/** Whether the signed-in user has at least one of `permissions`. */
export function useAnyPermission(permissions: readonly string[]): boolean {
  return useAuthStore((state) => hasAnyPermission(state.user, permissions))
}
