import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { runtimeAdminKeys } from '../runtime.keys'
import {
  createRuntimeBackup,
  deleteRuntimeBackup,
  deleteRuntimeDatabase,
  getRuntimeDatabase,
  getRuntimeTableData,
} from '../services/runtime.service'

function useInvalidateRuntimeAdmin(projectId: string) {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: runtimeAdminKeys.project(projectId) })
}

/** Runtime SQLite database info, tables and backups of a project. */
export function useRuntimeDatabase(projectId: string | undefined) {
  return useQuery({
    queryKey: runtimeAdminKeys.database(projectId ?? ''),
    queryFn: ({ signal }) => getRuntimeDatabase(projectId ?? '', signal),
    enabled: Boolean(projectId),
  })
}

export function useCreateRuntimeBackup(projectId: string) {
  const invalidate = useInvalidateRuntimeAdmin(projectId)
  return useMutation({
    mutationFn: () => createRuntimeBackup(projectId),
    onSuccess: invalidate,
  })
}

export function useDeleteRuntimeBackup(projectId: string) {
  const invalidate = useInvalidateRuntimeAdmin(projectId)
  return useMutation({
    mutationFn: (fileName: string) => deleteRuntimeBackup(projectId, fileName),
    onSuccess: invalidate,
  })
}

export function useDeleteRuntimeDatabase(projectId: string) {
  const invalidate = useInvalidateRuntimeAdmin(projectId)
  return useMutation({
    mutationFn: () => deleteRuntimeDatabase(projectId),
    onSuccess: invalidate,
  })
}

/** Paginated read-only data of a runtime table. */
export function useRuntimeTableData(
  projectId: string | undefined,
  table: string | undefined,
  params: { offset: number; limit: number },
  enabled = true,
) {
  return useQuery({
    queryKey: runtimeAdminKeys.table(projectId ?? '', table ?? '', params),
    queryFn: ({ signal }) => getRuntimeTableData(projectId ?? '', table ?? '', params, signal),
    enabled: Boolean(projectId && table) && enabled,
  })
}
