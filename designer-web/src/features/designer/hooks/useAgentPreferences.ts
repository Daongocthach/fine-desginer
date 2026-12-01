import { useSyncExternalStore } from 'react'

/** The assistant's model and skill choices, saved once and shared by every screen. */
export interface AgentPreferences {
  model: string
  skills: { id: string; enabled: boolean }[]
  /** Outline before building a new screen; on when unset. */
  outlineFirst?: boolean
}

const STORAGE_KEY = 'fine-design.agent-preferences'
const listeners = new Set<() => void>()
let cached: { raw: string | null; value: AgentPreferences | null } | undefined

function parse(raw: string | null): AgentPreferences | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<AgentPreferences>
    return {
      model: typeof value.model === 'string' ? value.model : '',
      skills: Array.isArray(value.skills)
        ? value.skills.filter(
            (item): item is AgentPreferences['skills'][number] =>
              !!item && typeof item.id === 'string' && typeof item.enabled === 'boolean',
          )
        : [],
      ...(typeof value.outlineFirst === 'boolean' ? { outlineFirst: value.outlineFirst } : {}),
    }
  } catch {
    return null
  }
}

function read(): AgentPreferences | null {
  let raw: string | null
  try {
    raw = localStorage.getItem(STORAGE_KEY)
  } catch {
    return cached?.value ?? null
  }
  if (!cached || cached.raw !== raw) cached = { raw, value: parse(raw) }
  return cached.value
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function saveAgentPreferences(preferences: AgentPreferences) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences))
  } catch {
    // Storage blocked: the choice still applies until the page reloads.
    cached = { raw: JSON.stringify(preferences), value: preferences }
  }
  listeners.forEach((listener) => listener())
}

/** Null until the user saves a choice for the first time. */
export function useAgentPreferences() {
  return useSyncExternalStore(subscribe, read, () => null)
}
