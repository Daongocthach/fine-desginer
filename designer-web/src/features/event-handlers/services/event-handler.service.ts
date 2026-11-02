import { api } from '@/services/api'
import type { EventHandler, EventHandlerInput } from '../types'

const base = (projectId: string) => `/projects/${encodeURIComponent(projectId)}/event-handlers`

/** Every screen handler of a project. */
export function listEventHandlers(projectId: string, signal?: AbortSignal) {
  return api.get<EventHandler[]>(base(projectId), { signal })
}

/** Replaces the handlers of a screen. */
export function replaceEventHandlers(projectId: string, screenId: string, handlers: EventHandlerInput[]) {
  return api.put<EventHandler[]>(base(projectId), { screenId, handlers })
}
