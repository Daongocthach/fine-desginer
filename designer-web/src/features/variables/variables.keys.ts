export const variableKeys = {
  all: ['variables'] as const,
  project: (projectId: string) => [...variableKeys.all, projectId] as const,
}
