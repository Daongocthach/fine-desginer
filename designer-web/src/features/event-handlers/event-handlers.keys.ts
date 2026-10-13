export const eventHandlerKeys = {
  all: ['event-handlers'] as const,
  project: (projectId: string) => [...eventHandlerKeys.all, projectId] as const,
}
