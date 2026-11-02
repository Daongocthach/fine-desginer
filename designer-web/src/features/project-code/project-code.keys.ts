export const codeKeys = {
  all: ['project-code'] as const,
  project: (projectId: string) => [...codeKeys.all, projectId] as const,
  startup: (projectId: string) => [...codeKeys.all, projectId, 'startup'] as const,
}
