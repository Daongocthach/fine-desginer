import type { User } from '@/types/user.types'

/** Matches display name, username or role code, ignoring case. */
export function filterUsers(users: readonly User[], query: string): readonly User[] {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return users
  return users.filter((user) => `${user.displayName} ${user.username} ${user.role}`.toLowerCase().includes(normalized))
}
