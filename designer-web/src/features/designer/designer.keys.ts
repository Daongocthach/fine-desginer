export const designerAgentKeys = {
  all: ['designer-agent'] as const,
  context: (screenId: string) => [...designerAgentKeys.all, 'context', screenId] as const,
  /** The assistant's status and quota are the same for every screen. */
  settings: () => [...designerAgentKeys.all, 'settings'] as const,
  usage: () => [...designerAgentKeys.all, 'usage'] as const,
  /** Conversations belong to a project: the same list on every screen. */
  conversations: (projectId: string) => [...designerAgentKeys.all, 'conversations', projectId] as const,
  progress: (screenId: string, requestId: string) =>
    [...designerAgentKeys.all, 'progress', screenId, requestId] as const,
  messages: (projectId: string, conversationId: string) =>
    [...designerAgentKeys.conversations(projectId), conversationId, 'messages'] as const,
  mcpDrafts: () => [...designerAgentKeys.all, 'mcp-draft'] as const,
  mcpDraft: (screenId: string) => [...designerAgentKeys.mcpDrafts(), screenId] as const,
}

export const symbolKeys = {
  all: ['project-symbols'] as const,
  project: (projectId: string) => [...symbolKeys.all, projectId] as const,
}

export const tagUsageKeys = {
  all: ['tag-usages'] as const,
  project: (projectId: string) => [...tagUsageKeys.all, projectId] as const,
}
