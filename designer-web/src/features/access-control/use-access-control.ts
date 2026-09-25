import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { accessControlApi } from '@/api/access-control.api'
import type { CreatePermissionPayload, CreateRolePayload } from './access-control.types'

export const accessControlKeys = {
  matrix: ['access-control', 'matrix'] as const,
  roles: ['access-control', 'roles'] as const,
}

export function useAccessControlMatrix() {
  return useQuery({ queryKey: accessControlKeys.matrix, queryFn: accessControlApi.getMatrix })
}

export function useAccessRoles() {
  return useQuery({ queryKey: accessControlKeys.roles, queryFn: accessControlApi.listRoles })
}

export function useAccessControlMutations() {
  const queryClient = useQueryClient()
  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: accessControlKeys.matrix }),
      queryClient.invalidateQueries({ queryKey: accessControlKeys.roles }),
    ])
  }

  const createRole = useMutation({
    mutationFn: (payload: CreateRolePayload) => accessControlApi.createRole(payload),
    onSuccess: refresh,
  })
  const createPermission = useMutation({
    mutationFn: (payload: CreatePermissionPayload) => accessControlApi.createPermission(payload),
    onSuccess: refresh,
  })
  const setRolePermission = useMutation({
    mutationFn: ({ roleId, permissionId, enabled }: { roleId: string; permissionId: string; enabled: boolean }) =>
      accessControlApi.setRolePermission(roleId, permissionId, enabled),
    onSuccess: refresh,
  })

  return { createRole, createPermission, setRolePermission }
}
