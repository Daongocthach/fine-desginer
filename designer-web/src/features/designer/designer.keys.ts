export const designerAgentKeys = {
  all: ['designer-agent'] as const,
  context: (screenId: string) => [...designerAgentKeys.all, 'context', screenId] as const,
  settings: (screenId: string) => [...designerAgentKeys.all, 'settings', screenId] as const,
}

export const symbolKeys = {
  all: ['project-symbols'] as const,
  project: (projectId: string) => [...symbolKeys.all, projectId] as const,
}
