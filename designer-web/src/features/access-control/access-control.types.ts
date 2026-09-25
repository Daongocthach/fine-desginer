export interface AccessRole {
  id: string
  code: string
  name: string
  description: string | null
  isSystem: boolean
  userCount: number
  permissionIds: string[]
  createdAt: string
  updatedAt: string
}

export interface AccessPermission {
  id: string
  code: string
  name: string
  description: string | null
  group: string
  isSystem: boolean
  createdAt: string
  updatedAt: string
}

export interface AccessControlMatrix {
  roles: AccessRole[]
  permissions: AccessPermission[]
}

export interface CreateRolePayload {
  code: string
  name: string
  description?: string
}

export interface CreatePermissionPayload {
  code: string
  name: string
  group?: string
  description?: string
}
