import { storage } from '@/utils/storage'

const PRESENCE_CLIENT_KEY = 'fine-designer:presence-client-id'

function createClientId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export function getPresenceClientId() {
  const existing = storage.get(PRESENCE_CLIENT_KEY)
  if (existing) return existing
  const clientId = createClientId()
  storage.set(PRESENCE_CLIENT_KEY, clientId)
  return clientId
}

export function getPresenceId(userId: string) {
  return `${userId}:${getPresenceClientId()}`
}
