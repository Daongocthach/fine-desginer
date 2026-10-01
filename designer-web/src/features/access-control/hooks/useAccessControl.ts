import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { accessControlKeys } from '../access-control.keys'
import { createRole, getAccessControlMatrix, listRoles, setRolePermission } from '../services'
import type { CreateRolePayload } from '../types'

export function useAccessControlMatrix() {
  return useQuery({ queryKey: accessControlKeys.matrix(), queryFn: ({ signal }) => getAccessControlMatrix(signal) })
}

export function useAccessRoles() {
  return useQuery({ queryKey: accessControlKeys.roles(), queryFn: ({ signal }) => listRoles(signal) })
}

export function useCreateRole() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateRolePayload) => createRole(payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: accessControlKeys.all }),
  })
}

export function useSetRolePermission() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ roleId, permissionId, enabled }: { roleId: string; permissionId: string; enabled: boolean }) =>
      setRolePermission(roleId, permissionId, enabled),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: accessControlKeys.all }),
  })
}
