/** Every key includes the project: saved requests of one project are never cached under another. */
export const restApiKeys = {
  all: ['rest-api'] as const,
  project: (projectId: string) => [...restApiKeys.all, 'project', projectId] as const,
  send: (projectId: string) => [...restApiKeys.project(projectId), 'send'] as const,
  /** Current value of the variable that holds a bearer token (Auth tab status line). */
  variableValues: (projectId: string) => [...restApiKeys.project(projectId), 'variable-value'] as const,
  variableValue: (projectId: string, name: string) => [...restApiKeys.variableValues(projectId), name] as const,
}
