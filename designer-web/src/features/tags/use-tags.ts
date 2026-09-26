import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { tagsApi } from '@/api/tags.api'
import type { TagBulkPayload, TagPayload } from './tag.types'

export function useProjectTags(projectId?: string, enabled = true) {
  return useQuery({
    queryKey: ['tags', 'project', projectId ?? ''],
    queryFn: () => tagsApi.list(projectId),
    enabled: Boolean(projectId) && enabled,
  })
}

export interface DeleteTagVariables {
  id: string
  projectId: string
}

export function useDeleteTag() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id }: DeleteTagVariables) => tagsApi.remove(id),
    onSuccess: async (tag, { projectId }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['tags', 'project', projectId] }),
        queryClient.invalidateQueries({ queryKey: ['tag-values', projectId] }),
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
        queryClient.invalidateQueries({ queryKey: ['datasources'] }),
        queryClient.invalidateQueries({ queryKey: ['widgets'] }),
      ])
      return tag
    },
  })
}

export function useCreateTag() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: TagPayload) => tagsApi.create(payload),
    onSuccess: async (tag, payload) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['tags', 'project', payload.projectId] }),
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
        queryClient.invalidateQueries({ queryKey: ['datasources'] }),
      ])
      return tag
    },
  })
}

export function useCreateTags() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: TagBulkPayload) => tagsApi.createBulk(payload),
    onSuccess: async (tags, payload) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['tags', 'project', payload.projectId] }),
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
        queryClient.invalidateQueries({ queryKey: ['datasources'] }),
      ])
      return tags
    },
  })
}
