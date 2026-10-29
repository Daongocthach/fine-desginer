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
  screenId: string;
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
  steps?: AgentStep[];
  lint?: LintReport;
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
