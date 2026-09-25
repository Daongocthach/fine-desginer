import type {
  AccessControlMatrix,
  AccessPermission,
  AccessRole,
  CreatePermissionPayload,
  CreateRolePayload,
} from '@/features/access-control/access-control.types'
import { httpClient } from './http-client'

export const accessControlApi = {
  getMatrix: () => httpClient<AccessControlMatrix>('/roles/matrix'),
  listRoles: () => httpClient<AccessRole[]>('/roles'),
  createRole: (payload: CreateRolePayload) =>
    httpClient<AccessRole>('/roles', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createPermission: (payload: CreatePermissionPayload) =>
    httpClient<AccessPermission>('/permissions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  setRolePermission: (roleId: string, permissionId: string, enabled: boolean) =>
    httpClient<{ roleId: string; permissionId: string; enabled: boolean }>(
      `/roles/${roleId}/permissions/${permissionId}`,
      { method: 'PUT', body: JSON.stringify({ enabled }) },
    ),
}
