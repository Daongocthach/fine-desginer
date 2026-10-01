import { api } from '@/services/api'
import type { AccessControlMatrix, AccessRole, CreateRolePayload } from '../types'

export function getAccessControlMatrix(signal?: AbortSignal) {
  return api.get<AccessControlMatrix>('/roles/matrix', { signal })
}

export function listRoles(signal?: AbortSignal) {
  return api.get<AccessRole[]>('/roles', { signal })
}

export function createRole(payload: CreateRolePayload) {
  return api.post<AccessRole>('/roles', payload)
}

export function setRolePermission(roleId: string, permissionId: string, enabled: boolean) {
  return api.put<{ roleId: string; permissionId: string; enabled: boolean }>(
    `/roles/${roleId}/permissions/${permissionId}`,
    { enabled },
  )
}
