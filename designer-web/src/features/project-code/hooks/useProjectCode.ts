import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { codeKeys } from '../project-code.keys'
import { createProjectCode, deleteProjectCode, listProjectCode, updateProjectCode } from '../services'
import type { SaveCodeInput } from '../types'
import { useRuntimeCodeAssets } from './useRuntimeCodeAssets'

/** Code assets of a project; inside runtime the published assets are used without a request. */
export function useProjectCode(projectId?: string) {
  const runtimeAssets = useRuntimeCodeAssets()
  return useQuery({
    queryKey: codeKeys.project(projectId ?? ''),
    queryFn: ({ signal }) => listProjectCode(projectId ?? '', signal),
    enabled: Boolean(projectId) && runtimeAssets === null,
    initialData: runtimeAssets ?? undefined,
  })
}

/** Creates the asset when `id` is missing, otherwise updates it at `revision`. */
export function useSaveCodeAsset(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, revision, ...input }: SaveCodeInput) =>
      id ? updateProjectCode(projectId, id, { ...input, revision }) : createProjectCode(projectId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: codeKeys.project(projectId) }),
  })
}

export function useDeleteCodeAsset(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, force }: { id: string; force?: boolean }) => deleteProjectCode(projectId, id, force),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: codeKeys.project(projectId) }),
  })
}
