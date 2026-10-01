import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { symbolKeys } from '../designer.keys'
import {
  createProjectSymbol,
  deleteProjectSymbol,
  listProjectSymbols,
  updateProjectSymbol,
} from '../services/project-symbols.service'
import type { SaveProjectSymbolInput } from '../types/symbol.types'

/** Reusable components of a project, shown in the palette. */
export function useProjectSymbols(projectId?: string) {
  return useQuery({
    queryKey: symbolKeys.project(projectId ?? ''),
    queryFn: ({ signal }) => listProjectSymbols(projectId ?? '', signal),
    enabled: Boolean(projectId),
  })
}

/** Creates the symbol when `id` is missing, otherwise updates it at `revision`. */
export function useSaveProjectSymbol(projectId?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, revision, ...input }: SaveProjectSymbolInput) =>
      id && revision !== undefined
        ? updateProjectSymbol(projectId ?? '', id, { ...input, revision })
        : createProjectSymbol(projectId ?? '', input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: symbolKeys.project(projectId ?? '') }),
  })
}

export function useDeleteProjectSymbol(projectId?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteProjectSymbol(projectId ?? '', id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: symbolKeys.project(projectId ?? '') }),
  })
}
