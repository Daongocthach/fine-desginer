import type { SavedScreenDesign, SaveScreenDesignPayload } from '@/features/screens/types'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import type { DesignerScreen } from './designer.types'

export interface AgentSkill {
  id: string
  name: string
  description: string
  instructions: string
  enabled: boolean
}

export interface AgentSettings {
  connected: boolean
  message: string
  defaultModel: string
  models: { id: string; vision: boolean }[]
  defaultSkills: AgentSkill[]
}

/**
 * `auto` answers or designs in one step without plan approval; `discuss` plans
 * first and `design` then generates the approved plan.
 */
export type AgentChatMode = 'discuss' | 'design' | 'auto'

export interface AgentChatInput {
  /** Conversation the request belongs to; the server keeps its history. */
  conversationId: string
  /** Also the id of the stored user message. */
  requestId: string
  mode: AgentChatMode
  approvedPlanId?: string
  prompt: string
  model?: string
  revision: number
  baseVersion: number
  draft: SaveScreenDesignPayload
  skills: AgentSkill[]
  images?: string[]
  /** Names of the attached images, kept in the history (image data is not stored). */
  imageNames?: string[]
}

export type AgentDesignOperation =
  | { type: 'ADD_WIDGET'; widget: SaveScreenDesignPayload['widgets'][number] }
  | { type: 'UPDATE_WIDGET'; widgetId: string; widget: SaveScreenDesignPayload['widgets'][number] }
  | { type: 'REMOVE_WIDGET'; widgetId: string }
  | { type: 'UPDATE_SCREEN'; screen: NonNullable<SaveScreenDesignPayload['screen']> }

export interface AgentProposal {
  kind: 'proposal'
  valid: boolean
  warnings: string[]
  model: string
  revision: number
  baseVersion: number
  operations: AgentDesignOperation[]
  appliedSkills: string[]
  normalizedProposal: { assistantMessage: string; design: SaveScreenDesignPayload }
}

export interface ApplyAgentProposalInput {
  baseVersion: number
  operations: AgentDesignOperation[]
  /** Assistant message carrying the proposal; the server marks it applied. */
  messageId?: string
}

export interface AgentMessageResponse {
  kind: 'message'
  messageId: string
  message: string
  readyToDesign: boolean
  planId?: string
  planExpiresAt?: string
  revision: number
  model?: string
}

export type AgentProposalResponse = AgentProposal & { messageId: string; proposalState: AgentProposalState }

export type AgentChatResponse = AgentProposalResponse | AgentMessageResponse

/** A chat of the current user with the assistant on one screen. */
export interface AgentConversation {
  id: string
  /** Null until the first message names it. */
  title: string | null
  createdAt: string
  updatedAt: string
  /** A request of this conversation is being processed on the server. */
  running: boolean
}

export type AgentStoredMessageStatus = 'RUNNING' | 'DONE' | 'FAILED' | 'CANCELLED'
export type AgentProposalState = 'PENDING' | 'APPLIED'

/** A message stored in a conversation. User message ids are the request ids. */
export interface AgentStoredMessage {
  id: string
  conversationId: string
  role: 'USER' | 'ASSISTANT'
  mode: 'discuss' | 'design'
  content: string
  status: AgentStoredMessageStatus
  error: string | null
  model: string | null
  imageNames: string[]
  readyToDesign: boolean
  designPrompt: string | null
  planId: string | null
  planExpiresAt: string | null
  planUsedAt: string | null
  proposal: AgentProposal | null
  proposalState: AgentProposalState | null
  appliedAt: string | null
  createdAt: string
}

export interface AgentWidgetDefinition {
  type: string
  name: string
  category: string
  description?: string | null
  defaultWidth: number
  defaultHeight: number
  defaultConfig: WidgetConfig
  propertySchema: WidgetConfig
}

export interface AgentTagResource {
  id: string
  name: string
  address: string
  dataType: string
  access: string
  unit?: string | null
  config: WidgetConfig
}

export interface DesignerAgentContext {
  protocolVersion: string
  instructions: string[]
  outputSchema: Record<string, unknown>
  screen: DesignerScreen & { widgets: DesignerWidget[] }
  widgetDefinitions: AgentWidgetDefinition[]
  tags: AgentTagResource[]
}

/** The design stored after applying a proposal. */
export type AppliedAgentDesign = SavedScreenDesign
