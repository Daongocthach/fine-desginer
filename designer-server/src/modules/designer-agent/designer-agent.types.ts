import type { AgentDesignOperationDto } from './dto/agent-design-operation.dto';
import {
  type AgentGlossaryOperation,
  type AgentScreenOperation,
  type AgentTagOperation,
} from './tools/agent-draft';
import { type AgentStep } from './tools/agent-loop';
import { type LintReport } from './tools/screen-lint';

export const MAX_APPLY_REBASE_ATTEMPTS = 5;
/** Model calls per design request: the first reply plus one corrective retry. */
export const MAX_PROPOSAL_ATTEMPTS = 2;

export type AgentHistory = { role: 'user' | 'assistant'; content: string }[];

export interface RunningRequest {
  requestId: string;
  /** Screen the request was sent from (it designs this screen). */
  screenId: string;
  /** Project of the conversation; requests are visible from any of its screens. */
  projectId: string;
  userId: string;
  controller: AbortController;
  /** Tool steps of the agent so far, shown while the request runs. */
  steps: AgentStep[];
}

/** Proposal extras of the tool-using agent. */
export interface ProposalExtras {
  tagOperations?: AgentTagOperation[];
  screenOperations?: AgentScreenOperation[];
  glossaryOperations?: AgentGlossaryOperation[];
  /** Changes to other screens the request opened (open_screen). */
  screenDesigns?: AgentScreenDesign[];
  steps?: AgentStep[];
  lint?: LintReport;
}

/** Widget operations of another screen of one proposal. */
export interface AgentScreenDesign {
  screenId: string;
  name: string;
  /** Created by the proposal's CREATE_SCREEN operation. */
  pending?: boolean;
  /** Stored design version when the proposal was made (0 for a pending screen). */
  baseVersion: number;
  operations: AgentDesignOperationDto[];
  warnings: string[];
}

/** Tag patch without undefined fields, in the shape of the tag update DTO. */
export function definedPatch(patch: {
  name?: string;
  unit?: string;
  dataType?: string;
  metadata?: Record<string, unknown>;
}) {
  return Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== undefined),
  ) as typeof patch;
}

export function isAbortError(error: unknown) {
  return error instanceof Error && error.name === 'AbortError';
}
