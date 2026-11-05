import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { runtimeAdminKeys } from '../runtime.keys'
import {
  addRuntimeColumn,
  createRuntimeBackup,
  createRuntimeTable,
  deleteRuntimeBackup,
  deleteRuntimeDatabase,
  deleteRuntimeRow,
  dropRuntimeTable,
  executeRuntimeSql,
  getRuntimeDatabase,
  getRuntimeSchema,
  getRuntimeTableData,
  insertRuntimeRow,
  updateRuntimeRow,
} from '../services/runtime.service'
import type {
  AddRuntimeColumnPayload,
  CreateRuntimeTablePayload,
  RuntimeSqlRequestDto,
  SaveRuntimeRowPayload,
} from '../types/runtime.types'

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

export function useCreateRuntimeTable(projectId: string) {
  const invalidate = useInvalidateRuntimeAdmin(projectId)
  return useMutation({
    mutationFn: (payload: CreateRuntimeTablePayload) => createRuntimeTable(projectId, payload),
    onSuccess: invalidate,
  })
}

export function useDropRuntimeTable(projectId: string) {
  const invalidate = useInvalidateRuntimeAdmin(projectId)
  return useMutation({
    mutationFn: (table: string) => dropRuntimeTable(projectId, table),
    onSuccess: invalidate,
  })
}

export function useAddRuntimeColumn(projectId: string, table: string) {
  const invalidate = useInvalidateRuntimeAdmin(projectId)
  return useMutation({
    mutationFn: (payload: AddRuntimeColumnPayload) => addRuntimeColumn(projectId, table, payload),
    onSuccess: invalidate,
  })
}

export function useInsertRuntimeRow(projectId: string, table: string) {
  const invalidate = useInvalidateRuntimeAdmin(projectId)
  return useMutation({
    mutationFn: (payload: SaveRuntimeRowPayload) => insertRuntimeRow(projectId, table, payload),
    onSuccess: invalidate,
  })
}

export function useUpdateRuntimeRow(projectId: string, table: string) {
  const invalidate = useInvalidateRuntimeAdmin(projectId)
  return useMutation({
    mutationFn: ({ rowId, payload }: { rowId: number; payload: SaveRuntimeRowPayload }) =>
      updateRuntimeRow(projectId, table, rowId, payload),
    onSuccess: invalidate,
  })
}

export function useDeleteRuntimeRow(projectId: string, table: string) {
  const invalidate = useInvalidateRuntimeAdmin(projectId)
  return useMutation({
    mutationFn: (rowId: number) => deleteRuntimeRow(projectId, table, rowId),
    onSuccess: invalidate,
  })
}

export function useRuntimeSchema(projectId: string | undefined) {
  return useQuery({
    queryKey: runtimeAdminKeys.schema(projectId ?? ''),
    queryFn: ({ signal }) => getRuntimeSchema(projectId ?? '', signal),
    enabled: Boolean(projectId),
  })
}

export function useExecuteRuntimeSql(projectId: string) {
  const invalidate = useInvalidateRuntimeAdmin(projectId)
  return useMutation({
    mutationFn: (payload: RuntimeSqlRequestDto) => executeRuntimeSql(projectId, payload),
    onSuccess: invalidate,
  })
}
