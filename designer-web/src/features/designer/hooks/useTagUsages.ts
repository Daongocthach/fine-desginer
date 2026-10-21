import { useQuery } from '@tanstack/react-query'
import { tagUsageKeys } from '../designer.keys'
import { getTagUsages } from '../services/tag-usages.service'

/** Where the tags of the project are used, broken references and unused tags (always fetched fresh). */
export function useTagUsages(projectId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: tagUsageKeys.project(projectId ?? ''),
    queryFn: ({ signal }) => getTagUsages(projectId ?? '', signal),
    enabled: enabled && Boolean(projectId),
    staleTime: 0,
  })
}
