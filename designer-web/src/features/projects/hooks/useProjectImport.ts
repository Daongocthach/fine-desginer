import { useMutation, useQueryClient } from '@tanstack/react-query'
import { projectKeys } from '../projects.keys'
import { cancelProjectImport, commitProjectImport, inspectProjectImport } from '../services'
import type { ProjectImportCommitPayload } from '../types'

export function useInspectProjectImport() {
  return useMutation({ mutationFn: (file: File) => inspectProjectImport(file) })
}

export function useCommitProjectImport() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ importId, payload }: { importId: string; payload: ProjectImportCommitPayload }) =>
      commitProjectImport(importId, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: projectKeys.list() }),
  })
}

export function useCancelProjectImport() {
  return useMutation({ mutationFn: (importId: string) => cancelProjectImport(importId) })
}
