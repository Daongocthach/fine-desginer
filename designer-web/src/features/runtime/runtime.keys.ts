export const runtimeKeys = {
  all: ['runtime'] as const,
  project: (projectId: string) => [...runtimeKeys.all, projectId] as const,
  publication: (projectId: string) => [...runtimeKeys.project(projectId), 'publication'] as const,
  state: (projectId: string) => [...runtimeKeys.project(projectId), 'state'] as const,
}

/** Designer-side management of a project's runtime SQLite database and backups. */
export const runtimeAdminKeys = {
  all: ['runtime-admin'] as const,
  project: (projectId: string) => [...runtimeAdminKeys.all, projectId] as const,
  database: (projectId: string) => [...runtimeAdminKeys.project(projectId), 'database'] as const,
  schema: (projectId: string) => [...runtimeAdminKeys.project(projectId), 'schema'] as const,
  table: (projectId: string, table: string, params?: { offset: number; limit: number }) =>
    [...runtimeAdminKeys.database(projectId), 'tables', table, params] as const,
}
