import { storage, STORAGE_KEYS } from '@/utils/storage'

function createClientId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

/** Identifies this browser for presence, so each open tab of a user counts once. */
export function getPresenceClientId() {
  const existing = storage.get(STORAGE_KEYS.presenceClientId)
  if (existing) return existing
  const clientId = createClientId()
  storage.set(STORAGE_KEYS.presenceClientId, clientId)
  return clientId
}

export function getPresenceId(userId: string) {
  return `${userId}:${getPresenceClientId()}`
}

/**
 * Other users that have the project open: one entry per user (several tabs or
 * browsers count once), without the signed-in user, in arrival order.
 */
export function otherOnlineUsers<T extends { id: string }>(users: readonly T[], currentUserId?: string): T[] {
  const seen = new Set<string>(currentUserId ? [currentUserId] : [])
  return users.filter((user) => {
    if (seen.has(user.id)) return false
    seen.add(user.id)
    return true
  })
}

interface PresencePerson {
  id: string
  username: string
  displayName?: string | null
  role?: string
}

/**
 * Everyone with the project open, the signed-in user first (added from the
 * session even before presence reports them), each user once.
 */
export function onlineUsersWithSelf(users: readonly PresencePerson[], currentUser?: PresencePerson | null) {
  const others = otherOnlineUsers(users, currentUser?.id)
  if (!currentUser) return others
  const self = users.find((user) => user.id === currentUser.id) ?? currentUser
  return [{ ...self, role: self.role ?? currentUser.role }, ...others]
}
