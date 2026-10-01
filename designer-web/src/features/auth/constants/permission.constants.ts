/** Permission codes checked by the frontend. The server enforces them independently. */
export const PERMISSIONS = {
  projectsCreate: 'projects.create',
  designerAccess: 'designer.access',
  usersManage: 'users.manage',
  rolesManage: 'roles.manage',
  connectionsManage: 'connections.manage',
} as const

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS]

/** System role codes with special meaning in the UI. */
export const ROLES = {
  admin: 'ADMIN',
  engineer: 'ENGINEER',
  operator: 'OPERATOR',
} as const
