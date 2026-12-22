export const tagKeys = {
  all: ['tags'] as const,
  project: (projectId: string) => [...tagKeys.all, 'project', projectId] as const,
  /** Under `project`, so invalidating a project's tags refreshes the paged list as well. */
  list: (projectId: string) => [...tagKeys.project(projectId), 'list'] as const,
  /** `usage` is the used/unused filter, '' for every tag. */
  summary: (projectId: string, q: string, usage = '') => [...tagKeys.list(projectId), 'summary', q, usage] as const,
  page: (projectId: string, q: string, datasourceId: string, offset: number, limit: number, usage = '') =>
    [...tagKeys.list(projectId), 'page', q, datasourceId, offset, limit, usage] as const,
}

export const tagValueKeys = {
  all: ['tag-values'] as const,
  project: (projectId: string) => [...tagValueKeys.all, projectId] as const,
  /** `tagDigest` identifies the requested tag set without hashing thousands of IDs on every render. */
  read: (projectId: string, mode: string, consumer: string, tagDigest: string) =>
    [...tagValueKeys.project(projectId), mode, consumer, tagDigest] as const,
}
