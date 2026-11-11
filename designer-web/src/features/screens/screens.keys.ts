export const screenKeys = {
  all: ['screens'] as const,
  project: (projectId: string) => [...screenKeys.all, 'project', projectId] as const,
  detail: (screenId: string) => [...screenKeys.all, 'detail', screenId] as const,
  groups: (projectId: string) => [...screenKeys.all, 'groups', projectId] as const,
}
