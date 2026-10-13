import { api } from '@/services/api'
import type { EventHandler, EventHandlerInput } from '../types'

const base = (projectId: string) => `/projects/${encodeURIComponent(projectId)}/event-handlers`

/** Every screen and project handler of a project. */
export function listEventHandlers(projectId: string, signal?: AbortSignal) {
  return api.get<EventHandler[]>(base(projectId), { signal })
}

/** Replaces the handlers of a screen, or of the project when `screenId` is null. */
export function replaceEventHandlers(projectId: string, screenId: string | null, handlers: EventHandlerInput[]) {
  return api.put<EventHandler[]>(base(projectId), { screenId, handlers })
}
