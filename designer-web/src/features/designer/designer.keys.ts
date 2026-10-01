export const designerAgentKeys = {
  all: ['designer-agent'] as const,
  context: (screenId: string) => [...designerAgentKeys.all, 'context', screenId] as const,
  settings: (screenId: string) => [...designerAgentKeys.all, 'settings', screenId] as const,
}
