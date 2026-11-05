import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { runtimeAdminKeys } from '../runtime.keys'
import {
  createRuntimeBackup,
  createRuntimeRole,
  createRuntimeUser,
  deleteRuntimeBackup,
  deleteRuntimeRole,
  deleteRuntimeUser,
  getRuntimeDatabase,
  getRuntimeOrganization,
  getRuntimeRoles,
  getRuntimeSettings,
  getRuntimeTableData,
  getRuntimeUserEvents,
  getRuntimeUsers,
  runtimePreviewLogin,
  updateRuntimeRole,
  updateRuntimeSettings,
  updateRuntimeUser,
} from '../services/runtime.service'
import type {
  RuntimeLoginPayload,
  RuntimeRolePayload,
  RuntimeSettingsPayload,
  RuntimeUserCreatePayload,
  RuntimeUserUpdatePayload,
} from '../types/runtime.types'

export function useRuntimeSettings(projectId: string | undefined) {
  return useQuery({
    queryKey: runtimeAdminKeys.settings(projectId ?? ''),
    queryFn: ({ signal }) => getRuntimeSettings(projectId ?? '', signal),
    enabled: Boolean(projectId),
  })
}

export function useUpdateRuntimeSettings(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: RuntimeSettingsPayload) => updateRuntimeSettings(projectId, payload),
    onSuccess: (settings) => queryClient.setQueryData(runtimeAdminKeys.settings(projectId), settings),
  })
}

/** Runtime roles of a project (also listed by the widget and screen access sections). */
export function useRuntimeRoles(projectId: string | undefined) {
  return useQuery({
    queryKey: runtimeAdminKeys.roles(projectId ?? ''),
    queryFn: ({ signal }) => getRuntimeRoles(projectId ?? '', signal),
    enabled: Boolean(projectId),
    staleTime: 30_000,
  })
}

function useInvalidateRuntimeAdmin(projectId: string) {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: runtimeAdminKeys.project(projectId) })
}

export function useCreateRuntimeRole(projectId: string) {
  const invalidate = useInvalidateRuntimeAdmin(projectId)
  return useMutation({
    mutationFn: (payload: RuntimeRolePayload) => createRuntimeRole(projectId, payload),
    onSuccess: invalidate,
  })
}

export function useUpdateRuntimeRole(projectId: string) {
  const invalidate = useInvalidateRuntimeAdmin(projectId)
  return useMutation({
    mutationFn: ({ roleId, payload }: { roleId: string; payload: RuntimeRolePayload }) =>
      updateRuntimeRole(projectId, roleId, payload),
    onSuccess: invalidate,
  })
}

export function useDeleteRuntimeRole(projectId: string) {
  const invalidate = useInvalidateRuntimeAdmin(projectId)
  return useMutation({ mutationFn: (roleId: string) => deleteRuntimeRole(projectId, roleId), onSuccess: invalidate })
}

export function useRuntimeUsers(projectId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: runtimeAdminKeys.users(projectId ?? ''),
    queryFn: ({ signal }) => getRuntimeUsers(projectId ?? '', signal),
    enabled: Boolean(projectId) && enabled,
  })
}

export function useCreateRuntimeUser(projectId: string) {
  const invalidate = useInvalidateRuntimeAdmin(projectId)
  return useMutation({
    mutationFn: (payload: RuntimeUserCreatePayload) => createRuntimeUser(projectId, payload),
    onSuccess: invalidate,
  })
}

export function useUpdateRuntimeUser(projectId: string) {
  const invalidate = useInvalidateRuntimeAdmin(projectId)
  return useMutation({
    mutationFn: ({ userId, payload }: { userId: string; payload: RuntimeUserUpdatePayload }) =>
      updateRuntimeUser(projectId, userId, payload),
    onSuccess: invalidate,
  })
}

export function useDeleteRuntimeUser(projectId: string) {
  const invalidate = useInvalidateRuntimeAdmin(projectId)
  return useMutation({ mutationFn: (userId: string) => deleteRuntimeUser(projectId, userId), onSuccess: invalidate })
}

/** Sign-in history of a runtime account. */
export function useRuntimeUserEvents(projectId: string, userId: string | undefined) {
  return useQuery({
    queryKey: runtimeAdminKeys.userEvents(projectId, userId ?? ''),
    queryFn: ({ signal }) => getRuntimeUserEvents(projectId, userId ?? '', signal),
    enabled: Boolean(userId),
  })
}

/** Departments and workshops already used, suggested when creating accounts. */
export function useRuntimeOrganization(projectId: string) {
  return useQuery({
    queryKey: runtimeAdminKeys.organization(projectId),
    queryFn: ({ signal }) => getRuntimeOrganization(projectId, signal),
    staleTime: 60_000,
  })
}

/** Designer preview signed in as a test account (no runtime session). */
export function useRuntimePreviewLogin(projectId: string) {
  return useMutation({ mutationFn: (payload: RuntimeLoginPayload) => runtimePreviewLogin(projectId, payload) })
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
