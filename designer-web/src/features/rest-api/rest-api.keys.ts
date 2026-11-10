/** Every key includes the project: saved requests of one project are never cached under another. */
export const restApiKeys = {
  all: ['rest-api'] as const,
  project: (projectId: string) => [...restApiKeys.all, 'project', projectId] as const,
  send: (projectId: string) => [...restApiKeys.project(projectId), 'send'] as const,
}
