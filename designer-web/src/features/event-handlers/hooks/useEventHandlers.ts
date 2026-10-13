import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { codeKeys } from '@/features/project-code/project-code.keys'
import { eventHandlerKeys } from '../event-handlers.keys'
import { listEventHandlers, replaceEventHandlers } from '../services'
import type { EventHandler, EventHandlerInput } from '../types'

/** Screen and project event handlers of a project (designer API). */
export function useEventHandlers(projectId?: string) {
  return useQuery({
    queryKey: eventHandlerKeys.project(projectId ?? ''),
    queryFn: ({ signal }) => listEventHandlers(projectId ?? '', signal),
    enabled: Boolean(projectId),
  })
}

/** Saves the whole chain list of one scope (a screen, or the project with `screenId: null`). */
export function useReplaceEventHandlers(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ screenId, handlers }: { screenId: string | null; handlers: EventHandlerInput[] }) =>
      replaceEventHandlers(projectId, screenId, handlers),
    onSuccess: (saved, { screenId }) => {
      queryClient.setQueryData<EventHandler[]>(eventHandlerKeys.project(projectId), (current) => [
        ...(current ?? []).filter((handler) => handler.screenId !== screenId),
        ...saved,
      ])
      void queryClient.invalidateQueries({ queryKey: codeKeys.project(projectId) })
    },
  })
}
