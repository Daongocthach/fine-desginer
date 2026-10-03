export const tagKeys = {
  all: ['tags'] as const,
  project: (projectId: string) => [...tagKeys.all, 'project', projectId] as const,
  /** Under `project`, so invalidating a project's tags refreshes the paged list as well. */
  list: (projectId: string) => [...tagKeys.project(projectId), 'list'] as const,
  summary: (projectId: string, q: string) => [...tagKeys.list(projectId), 'summary', q] as const,
  page: (projectId: string, q: string, datasourceId: string, offset: number, limit: number) =>
    [...tagKeys.list(projectId), 'page', q, datasourceId, offset, limit] as const,
}

export const tagValueKeys = {
  all: ['tag-values'] as const,
  project: (projectId: string) => [...tagValueKeys.all, projectId] as const,
  /** `tagDigest` identifies the requested tag set without hashing thousands of IDs on every render. */
  read: (projectId: string, mode: string, consumer: string, tagDigest: string) =>
    [...tagValueKeys.project(projectId), mode, consumer, tagDigest] as const,
}
