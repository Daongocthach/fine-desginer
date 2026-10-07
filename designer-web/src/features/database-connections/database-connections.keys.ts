import { DatabaseConnectionListParams } from './types'

export const databaseConnectionKeys = {
  all: ['database-connections'] as const,
  project: (projectId: string) =>
    [...databaseConnectionKeys.all, projectId] as const,
  lists: (projectId: string) =>
    [...databaseConnectionKeys.project(projectId), 'list'] as const,
  list: (projectId: string, params: DatabaseConnectionListParams) =>
    [...databaseConnectionKeys.lists(projectId), params] as const,
}
