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

/** One quota window of a provider account, e.g. "Gemini (5h)". */
export interface AgentQuotaWindow {
  key: string
  label: string
  remainingPercent: number
  resetAt: string | null
}

/** Remaining quota of the AI provider accounts behind 9Router (Antigravity). */
export interface AgentUsage {
  /** False when the server has no 9Router dashboard password. */
  configured: boolean
  accounts: { provider: string; name: string; plan?: string; quotas: AgentQuotaWindow[]; error?: string }[]
  message?: string
  fetchedAt: string
}

/**
 * `auto` answers or designs in one step without plan approval; `discuss` plans
 * first and `design` then generates the approved plan.
 */
export type AgentChatMode = 'discuss' | 'design' | 'auto'

export interface AgentChatInput {
  priority?: boolean
  /** Conversation the request belongs to; the server keeps its history. */
  conversationId: string
  /** Also the id of the stored user message. */
  requestId: string
  mode: AgentChatMode
  approvedPlanId?: string
  prompt: string
  model?: string
  /** Ask for an outline before building a new screen (default on). */
  outlineFirst?: boolean
  revision: number
  baseVersion: number
  draft: SaveScreenDesignPayload
  skills: AgentSkill[]
  images?: string[]
  /** Names of the attached images, kept in the history (image data is not stored). */
  imageNames?: string[]
  /** Saved widgets selected on the canvas; the assistant's tools act on them by default. */
  selection?: string[]
}

export type AgentDesignOperation =
  | { type: 'ADD_WIDGET'; widget: SaveScreenDesignPayload['widgets'][number] }
  | { type: 'UPDATE_WIDGET'; widgetId: string; widget: SaveScreenDesignPayload['widgets'][number] }
  | { type: 'REMOVE_WIDGET'; widgetId: string }
  | { type: 'UPDATE_SCREEN'; screen: NonNullable<SaveScreenDesignPayload['screen']> }

/** Project tag change proposed by the assistant. CREATE_TAG ids are placeholders until applied. */
/** Screen a proposal adds to the project; `screenId` is a placeholder until applied. */
/**
 * Glossary change of a proposal: a new `{t.key}` term, or texts for the empty
 * languages of an existing one (texts already in the glossary are kept).
 */
export interface AgentGlossaryOperation {
  key: string
  texts: Record<string, string>
  isNew: boolean
}

export interface AgentScreenOperation {
  type: 'CREATE_SCREEN'
  screenType?: 'PAGE' | 'POPUP'
  screenId: string
  name: string
}

export type AgentTagOperation =
  | {
      type: 'CREATE_TAG'
      tagId: string
      tag: {
        datasourceId: string
        name: string
        address: string
        dataType: string
        access?: 'READ' | 'WRITE' | 'READ_WRITE'
        unit?: string
        metadata?: Record<string, unknown>
      }
    }
  | {
      type: 'UPDATE_TAG'
      tagId: string
      name?: string
      patch: { name?: string; unit?: string; dataType?: string; metadata?: Record<string, unknown> }
    }
  | { type: 'DELETE_TAG'; tagId: string; name?: string }

/** One tool call of the assistant. */
export interface AgentStep {
  tool: string
  ok: boolean
  summary: string
}

export interface AgentLintIssue {
  rule: string
  severity: 'error' | 'warning' | 'info'
  message: string
  widgetIds: string[]
}

/** Rule-based review of the proposed screen (0–100). */
export interface AgentLintReport {
  score: number
  counts: Record<AgentLintIssue['severity'], number>
  issues: AgentLintIssue[]
}

/** Widget operations of another screen of one proposal (the assistant opened it). */
export interface AgentScreenDesign {
  /** Stored screen, or the placeholder id of a CREATE_SCREEN operation. */
  screenId: string
  name: string
  /** Created by the proposal. */
  pending?: boolean
  baseVersion: number
  operations: AgentDesignOperation[]
  warnings: string[]
}

export interface AgentProgress {
  running: boolean
  steps: AgentStep[]
}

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
  /** Tag changes applied together with the widget operations. */
  tagOperations?: AgentTagOperation[]
  /** Screens created together with the widget operations. */
  screenOperations?: AgentScreenOperation[]
  /** Glossary terms added or completed by a screen translation. */
  glossaryOperations?: AgentGlossaryOperation[]
  /** Changes to other screens of the project, saved together. */
  screenDesigns?: AgentScreenDesign[]
  steps?: AgentStep[]
  lint?: AgentLintReport
}

export interface ApplyAgentProposalInput {
  baseVersion: number
  operations: AgentDesignOperation[]
  tagOperations?: AgentTagOperation[]
  screenOperations?: AgentScreenOperation[]
  glossaryOperations?: AgentGlossaryOperation[]
  screenDesigns?: Pick<AgentScreenDesign, 'screenId' | 'operations'>[]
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

/** A chat of the current user with the assistant in one project; it follows them across screens. */
export interface AgentConversation {
  id: string
  /** Null until the first message names it. */
  title: string | null
  createdAt: string
  updatedAt: string
  /** A request of this conversation is being processed on the server. */
  running: boolean
}

export type AgentStoredMessageStatus = 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED' | 'CANCELLED'
export type AgentProposalState = 'PENDING' | 'APPLIED'

/** A message stored in a conversation. User message ids are the request ids. */
export interface AgentStoredMessage {
  id: string
  conversationId: string
  /** Screen the message was sent from; its proposal applies there. Null once deleted. */
  screenId?: string | null
  screenName?: string | null
  role: 'USER' | 'ASSISTANT'
  mode: 'discuss' | 'design'
  content: string
  status: AgentStoredMessageStatus
  error: string | null
  model: string | null
  imageNames: string[]
  /** Widgets selected on the canvas when the user sent the message. */
  selection?: string[]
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
export type AppliedAgentDesign = SavedScreenDesign & {
  /** Other screens the proposal saved. */
  otherScreens?: { id: string; name: string }[]
}

/** The current user's pending draft of a screen from an MCP client (Claude Code, VSCode). */
export interface McpDraft {
  /** Null when the draft has no changes. */
  proposal: AgentProposal | null
  /** Sent back when applying; the server refuses a draft changed since. */
  draftRevision: number | null
}
