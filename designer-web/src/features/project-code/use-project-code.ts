import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { projectCodeApi } from '@/api/project-code.api'
import type { CodeInput } from './code.types'
import { useRuntimeCodeAssets } from './runtime-code-context'
export const codeKey = (id?: string) => ['project-code', id] as const
export function useProjectCode(projectId?: string) {
  const runtimeAssets = useRuntimeCodeAssets()
  return useQuery({
    queryKey: codeKey(projectId),
    queryFn: () => projectCodeApi.list(projectId!),
    enabled: Boolean(projectId) && runtimeAssets === null,
    initialData: runtimeAssets ?? undefined,
  })
}
export function useCodeMutations(projectId: string) {
  const client = useQueryClient()
  const refresh = () => client.invalidateQueries({ queryKey: codeKey(projectId) })
  const save = useMutation({
    mutationFn: ({ id, revision, ...input }: CodeInput & { id?: string; revision?: number }) =>
      id
        ? projectCodeApi.update(projectId, id, { ...input, revision: revision! })
        : projectCodeApi.create(projectId, input),
    onSuccess: refresh,
  })
  const remove = useMutation({ mutationFn: (id: string) => projectCodeApi.remove(projectId, id), onSuccess: refresh })
  return { save, remove }
}
