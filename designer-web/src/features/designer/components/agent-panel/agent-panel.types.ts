import type { AgentProposal, AgentStoredMessage } from '@/features/designer/types'
import type { AgentTask } from '@/features/designer/hooks/useAgentConversationRuns'

export interface Attachment {
  file: File
  previewUrl: string
}

export const MAX_ATTACHMENTS = 3
/** Selected widgets shown as badges above the message box; the rest are counted. */
export const MAX_SELECTION_BADGES = 4
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type MessageStatus = 'queued' | 'running' | 'cancelled' | 'failed'

/** A message as shown: stored on the server, or still local (queued, or failed before being stored). */
export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  imageNames: string[]
  selection: string[]
  status?: MessageStatus
  error?: string
  stored?: AgentStoredMessage
}

export interface OpenProposal {
  proposal: AgentProposal
  conversationId: string
  messageId?: string
  applied: boolean
  /** Screen the proposal was made on, when it is not the open one. */
  targetScreen?: { id: string; name: string }
}

const STORED_STATUS: Partial<Record<AgentStoredMessage['status'], MessageStatus>> = {
  RUNNING: 'running',
  QUEUED: 'queued',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
}

export function storedMessage(message: AgentStoredMessage): ChatMessage {
  return {
    id: message.id,
    role: message.role === 'USER' ? 'user' : 'assistant',
    content: message.content,
    imageNames: message.imageNames,
    selection: message.selection ?? [],
    status: message.role === 'USER' ? STORED_STATUS[message.status] : undefined,
    error: message.error ?? undefined,
    stored: message,
  }
}

export function localMessage(task: AgentTask, status: MessageStatus, error?: string): ChatMessage {
  return {
    id: task.id,
    role: 'user',
    content: task.content,
    imageNames: task.imageNames,
    selection: task.selection ?? [],
    status,
    error,
  }
}
