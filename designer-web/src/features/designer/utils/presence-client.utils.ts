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
