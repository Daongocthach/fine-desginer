import { useCallback, useContext } from 'react'
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { datasourceKeys } from '@/features/datasources/datasources.keys'
import { tagKeys, tagValueKeys } from '@/features/tags/tags.keys'
import type { TagValueConsumer } from '@/features/tags/types'
import { VariableWriterContext } from '../variable-writer.context'
import {
  createProjectVariable,
  deleteProjectVariable,
  listProjectVariables,
  updateProjectVariable,
  writeProjectVariable,
} from '../services'
import type { VariablePayload, VariableWriter } from '../types'
import { variableKeys } from '../variables.keys'

export function useProjectVariables(projectId: string | undefined) {
  return useQuery({
    queryKey: variableKeys.project(projectId ?? ''),
    queryFn: ({ signal }) => listProjectVariables(projectId ?? '', signal),
    enabled: Boolean(projectId),
  })
}

/** Variables are tags too: tag lists, connection counts and values follow. */
function invalidateVariables(queryClient: QueryClient, projectId: string) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: variableKeys.project(projectId) }),
    queryClient.invalidateQueries({ queryKey: tagKeys.project(projectId) }),
    queryClient.invalidateQueries({ queryKey: datasourceKeys.project(projectId) }),
  ])
}

export function useCreateVariable(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: VariablePayload) => createProjectVariable(projectId, payload),
    onSuccess: () => invalidateVariables(queryClient, projectId),
  })
}

export function useUpdateVariable(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...payload }: Partial<VariablePayload> & { id: string }) =>
      updateProjectVariable(projectId, id, payload),
    onSuccess: () =>
      Promise.all([
        invalidateVariables(queryClient, projectId),
        // A new type resets the value.
        queryClient.invalidateQueries({ queryKey: tagValueKeys.project(projectId) }),
      ]),
  })
}

export function useDeleteVariable(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteProjectVariable(projectId, id),
    onSuccess: () => {
      void invalidateVariables(queryClient, projectId)
    },
  })
}

/** Writer of the designer preview (`ctx.setVar`), with the page's consumer. */
export function useDesignerVariableWriter(projectId: string | undefined, consumer: TagValueConsumer): VariableWriter {
  return useCallback(
    async (name: string, value: unknown) => {
      if (!projectId) throw new Error('No project')
      await writeProjectVariable(projectId, { name, value, consumer })
    },
    [consumer, projectId],
  )
}

/** The writer scripts use; null where scripts cannot write variables (designer canvas). */
export function useVariableWriter(): VariableWriter | null {
  return useContext(VariableWriterContext)
}
