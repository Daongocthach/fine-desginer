export const runtimeKeys = {
  all: ['runtime'] as const,
  project: (projectId: string) => [...runtimeKeys.all, projectId] as const,
  access: (projectId: string) => [...runtimeKeys.project(projectId), 'access'] as const,
  /** `viewerKey` identifies the session the data was read for (it depends on the role). */
  viewer: (projectId: string, viewerKey: string) => [...runtimeKeys.project(projectId), 'viewer', viewerKey] as const,
  publication: (projectId: string, viewerKey: string) =>
    [...runtimeKeys.viewer(projectId, viewerKey), 'publication'] as const,
  state: (projectId: string, viewerKey: string) => [...runtimeKeys.viewer(projectId, viewerKey), 'state'] as const,
  accounts: (projectId: string, viewerKey: string) =>
    [...runtimeKeys.viewer(projectId, viewerKey), 'accounts'] as const,
}

/** Designer-side management of a project's runtime access. */
export const runtimeAdminKeys = {
  all: ['runtime-admin'] as const,
  project: (projectId: string) => [...runtimeAdminKeys.all, projectId] as const,
  database: (projectId: string) => [...runtimeAdminKeys.project(projectId), 'database'] as const,
  table: (projectId: string, table: string, params?: { offset: number; limit: number }) =>
    [...runtimeAdminKeys.database(projectId), 'tables', table, params] as const,
  settings: (projectId: string) => [...runtimeAdminKeys.project(projectId), 'settings'] as const,
  roles: (projectId: string) => [...runtimeAdminKeys.project(projectId), 'roles'] as const,
  users: (projectId: string) => [...runtimeAdminKeys.project(projectId), 'users'] as const,
  userEvents: (projectId: string, userId: string) => [...runtimeAdminKeys.users(projectId), userId, 'events'] as const,
  organization: (projectId: string) => [...runtimeAdminKeys.users(projectId), 'organization'] as const,
}
