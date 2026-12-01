import { BadRequestException } from '@nestjs/common';
import type { AgentProposalValidator } from './agent-proposal-validator';
import type { AgentScreenDesign } from './designer-agent.types';
import type { DesignerAgentService } from './designer-agent.service';
import type { AgentDraft, DraftScreenState } from './tools/agent-draft';

type Validate = DesignerAgentService['validate'];

/**
 * Loads another screen of the request's project into the draft (open_screen).
 * Screens of other projects are refused.
 */
export async function loadDraftScreen(
  validator: AgentProposalValidator,
  projectId: string,
  screenId: string,
) {
  const context = await validator.getContext(screenId);
  if (context.screen.projectId !== projectId)
    throw new BadRequestException('Màn hình không thuộc dự án này.');
  if (context.screen.widgets.length > 1000)
    throw new BadRequestException('Tối đa 1000 widget.');
  return {
    screen: {
      id: context.screen.id,
      projectId: context.screen.projectId,
      width: context.screen.width,
      height: context.screen.height,
      name: context.screen.name,
      designVersion: context.screen.designVersion,
    },
    base: validator.documentFromContext(context),
  };
}

/** Checks one screen draft; a pending screen is checked against the request's screen. */
function checkState(
  draft: AgentDraft,
  state: DraftScreenState,
  validator: AgentProposalValidator,
  validate: Validate,
  message: string,
) {
  return validate(
    state.screen.pending ? draft.primaryScreenId : state.screen.id,
    { assistantMessage: message, design: structuredClone(state.document) },
    new Set(draft.pendingTags.keys()),
    validator.savedBindings(state.base),
  );
}

/** Warnings of every changed screen of the draft (throws when one cannot be saved). */
export async function validateDraftScreens(
  draft: AgentDraft,
  validator: AgentProposalValidator,
  validate: Validate,
) {
  const warnings: string[] = [];
  for (const state of draft.screenStates()) {
    const primary = state.screen.id === draft.primaryScreenId;
    if (
      !primary &&
      JSON.stringify(state.base) === JSON.stringify(state.document)
    )
      continue;
    const checked = await checkState(
      draft,
      state,
      validator,
      validate,
      'Đề xuất.',
    );
    const label = primary ? '' : `[${state.screen.name ?? state.screen.id}] `;
    warnings.push(...checked.warnings.map((warning) => `${label}${warning}`));
  }
  return warnings;
}

/** Widget operations of the other screens the request changed. */
export async function draftScreenDesigns(
  draft: AgentDraft,
  validator: AgentProposalValidator,
  validate: Validate,
): Promise<AgentScreenDesign[]> {
  const designs: AgentScreenDesign[] = [];
  for (const state of draft.otherScreenChanges()) {
    const checked = await checkState(
      draft,
      state,
      validator,
      validate,
      'Đề xuất.',
    );
    designs.push({
      screenId: state.screen.id,
      name: state.screen.name ?? state.screen.id,
      ...(state.screen.pending ? { pending: true } : {}),
      baseVersion: state.screen.designVersion ?? 0,
      operations: validator.diffOperations(state.base, state.document),
      warnings: checked.warnings,
    });
  }
  return designs.filter((design) => design.operations.length > 0);
}
