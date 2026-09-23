import { useQuery } from '@tanstack/react-query'
import { tagsApi } from '@/api/tags.api'

export function useProjectTags(projectId?: string, enabled = true) {
  return useQuery({
    queryKey: ['tags', 'project', projectId ?? ''],
    queryFn: () => tagsApi.list(projectId),
    enabled: Boolean(projectId) && enabled,
  })
}
