export const tagKeys = {
  all: ['tags'] as const,
  project: (projectId: string) => [...tagKeys.all, 'project', projectId] as const,
}

export const tagValueKeys = {
  all: ['tag-values'] as const,
  project: (projectId: string) => [...tagValueKeys.all, projectId] as const,
  /** `tagDigest` identifies the requested tag set without hashing thousands of IDs on every render. */
  read: (projectId: string, mode: string, consumer: string, tagDigest: string) =>
    [...tagValueKeys.project(projectId), mode, consumer, tagDigest] as const,
}
