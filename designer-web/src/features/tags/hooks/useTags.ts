import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { datasourceKeys } from '@/features/datasources/datasources.keys'
import { projectKeys } from '@/features/projects/projects.keys'
import { widgetKeys } from '@/features/widgets/widgets.keys'
import { createTag, createTags, deleteTag, listProjectTags, updateTag, writeTagValue } from '../services'
import { tagKeys, tagValueKeys } from '../tags.keys'
import type { TagBulkPayload, TagPayload, TagUpdatePayload, TagWritePayload } from '../types'

export function useProjectTags(projectId?: string, enabled = true) {
  return useQuery({
    queryKey: tagKeys.project(projectId ?? ''),
    queryFn: ({ signal }) => listProjectTags(projectId ?? '', signal),
    enabled: Boolean(projectId) && enabled,
  })
}

/** Tag counts appear on projects and connections, so both are refreshed with the project's tags. */
function invalidateAfterTagChange(queryClient: QueryClient, projectId: string) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: tagKeys.project(projectId) }),
    queryClient.invalidateQueries({ queryKey: projectKeys.all }),
    queryClient.invalidateQueries({ queryKey: datasourceKeys.all }),
  ])
}

export function useCreateTag() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: TagPayload) => createTag(payload),
    onSuccess: (_tag, payload) => invalidateAfterTagChange(queryClient, payload.projectId),
  })
}

export function useCreateTags() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: TagBulkPayload) => createTags(payload),
    onSuccess: (_tags, payload) => invalidateAfterTagChange(queryClient, payload.projectId),
  })
}

export interface UpdateTagVariables {
  id: string
  projectId: string
  payload: TagUpdatePayload
}

export function useUpdateTag() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: UpdateTagVariables) => updateTag(id, payload),
    onSuccess: (_tag, { projectId }) => invalidateAfterTagChange(queryClient, projectId),
  })
}

export interface DeleteTagVariables {
  id: string
  projectId: string
}

/** Deleting a tag also removes its widget bindings and live values. */
export function useDeleteTag() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id }: DeleteTagVariables) => deleteTag(id),
    onSuccess: (_tag, { projectId }) => {
      void Promise.all([
        invalidateAfterTagChange(queryClient, projectId),
        queryClient.invalidateQueries({ queryKey: tagValueKeys.project(projectId) }),
        queryClient.invalidateQueries({ queryKey: widgetKeys.all }),
      ])
    },
  })
}

/** Writes a value to a writable tag; live values pick the change up on their next update. */
export function useWriteTagValue(projectId?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: TagWritePayload) => writeTagValue(projectId ?? '', payload),
    onSuccess: () => {
      if (projectId) void queryClient.invalidateQueries({ queryKey: tagValueKeys.project(projectId) })
    },
  })
}
