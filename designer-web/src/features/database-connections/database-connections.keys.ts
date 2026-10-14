import { DatabaseConnectionListParams } from './types'

export const databaseConnectionKeys = {
  all: ['database-connections'] as const,
  project: (projectId: string) => [...databaseConnectionKeys.all, projectId] as const,
  lists: (projectId: string) => [...databaseConnectionKeys.project(projectId), 'list'] as const,
  list: (projectId: string, params: DatabaseConnectionListParams) =>
    [...databaseConnectionKeys.lists(projectId), params] as const,
  /** Tables and columns of one connection (not under `lists`: creating a connection keeps it). */
  schema: (projectId: string, id: string) => [...databaseConnectionKeys.project(projectId), 'schema', id] as const,
  /** Paged list loaded page by page (sidebar); invalidated with `lists`. */
  infinite: (projectId: string, q: string) => [...databaseConnectionKeys.lists(projectId), 'infinite', { q }] as const,
}
