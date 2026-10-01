import type { User } from '@/types/user.types'
import type { UserFormValues } from '../schemas'
import type { CreateUserPayload, UpdateUserPayload } from '../types'

/** Role preselected for a new user. */
export const DEFAULT_USER_ROLE = 'VIEWER'

export function toUserFormValues(user: User | null): UserFormValues {
  if (!user) return { displayName: '', username: '', password: '', role: DEFAULT_USER_ROLE, status: 'ACTIVE' }
  return { displayName: user.displayName, username: user.username, password: '', role: user.role, status: user.status }
}

export function toCreateUserPayload(values: UserFormValues): CreateUserPayload {
  return { ...values }
}

/** The password is only sent when a new one was entered. */
export function toUpdateUserPayload({ password, ...values }: UserFormValues): UpdateUserPayload {
  return password ? { ...values, password } : values
}
