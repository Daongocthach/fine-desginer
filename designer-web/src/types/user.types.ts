/** Role code of a user, e.g. `ADMIN`, `ENGINEER`, `OPERATOR` or a custom role. */
export type UserRole = string

export type UserStatus = 'ACTIVE' | 'INACTIVE'

/** A user account. Shared by auth, user management, project members and presence. */
export interface User {
  id: string
  username: string
  displayName: string
  role: UserRole
  /** Permission codes granted to the user's role (only on the signed-in user). */
  permissions?: string[]
  status: UserStatus
  createdAt: string
  updatedAt: string
}
