import type { User, UserStatus } from '@/types/user.types'

export interface UserFilters {
  query: string
  /** Empty string: every status. */
  status: UserStatus | ''
  /** Role code; empty string: every role. */
  role: string
}

/** Matches display name, username or role code (ignoring case), then the status and role filters. */
export function filterUsers(users: readonly User[], filters: UserFilters): readonly User[] {
  const normalized = filters.query.trim().toLowerCase()
  return users.filter(
    (user) =>
      (!filters.status || user.status === filters.status) &&
      (!filters.role || user.role === filters.role) &&
      (!normalized || `${user.displayName} ${user.username} ${user.role}`.toLowerCase().includes(normalized)),
  )
}
