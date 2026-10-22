/** A user with the project open; one entry per browser tab (`presenceId`). */
export interface ProjectPresenceUser {
  presenceId: string
  id: string
  username: string
  displayName: string | null
  role?: string
}
