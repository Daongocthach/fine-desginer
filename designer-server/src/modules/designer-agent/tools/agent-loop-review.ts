import type { AgentStep } from './agent-loop';
import type { AgentToolContext } from './agent-tool.types';
import {
  RENDER_PREVIEW_CACHE,
  RENDER_PREVIEW_TOOL,
  type RenderPreviewState,
} from './render-preview';
import type { LintReport } from './screen-lint';

/**
 * Self-check before a build is handed to the user: one rendered look at the
 * draft (vision models) and a lint score target, each fed back to the model
 * as a fix-or-finish request. Bounded so a turn never loops on taste.
 */

/** Visual reviews of a build without reference images. */
export const MAX_VISUAL_REVIEWS = 1;
/** Widgets a request must add or change before its result is reviewed by eye. */
export const VISUAL_REVIEW_MIN_WIDGETS = 5;
/** Lint score a build should reach before finishing. */
export const LINT_TARGET = 80;

const REVIEW_PROMPT =
  'The attached last image is the current draft. Review it like a senior HMI designer: misaligned or cramped items, text cut off or overflowing, empty or unbalanced areas, weak hierarchy (title, KPI values, labels), poor contrast, anything missing from the request. Fix real problems with tools (update_widgets, or remove a container and build_layout it again), then finish again. If it already looks right, finish now without changes.';

export interface ReviewState {
  visualReviews: number;
  lintNudges: number;
}

/** Renders the draft for a visual self-review; true when the model should look again. */
export async function visualReview(
  tools: AgentToolContext,
  options: { vision?: boolean; build: boolean },
  state: ReviewState,
  push: (text: string) => void,
  record: (step: AgentStep) => void,
) {
  if (!options.vision || !options.build || state.visualReviews >= MAX_VISUAL_REVIEWS) return false;
  if (tools.draft.changedWidgetIds().size < VISUAL_REVIEW_MIN_WIDGETS) return false;
  const preview = tools.cache.get(RENDER_PREVIEW_CACHE) as RenderPreviewState | undefined;
  if (preview?.snapshot === JSON.stringify(tools.draft.document)) return false;
  state.visualReviews += 1;
  const result = (await RENDER_PREVIEW_TOOL.run({}, tools)) as { rendered?: boolean; note?: string };
  record({ tool: 'render_preview', ok: Boolean(result.rendered), summary: 'render_preview: tự kiểm tra' });
  // No image (no browser or web server): nothing to look at, finish normally.
  if (!result.rendered) return false;
  push(`RESULT render_preview: ${REVIEW_PROMPT}`);
  return true;
}

/** Fix request when a build ends below the lint target; undefined when it is fine. */
export function lintNudge(
  lint: LintReport,
  changed: Set<string>,
  options: { build: boolean },
  state: ReviewState,
): string | undefined {
  if (!options.build || state.lintNudges >= 1 || lint.score >= LINT_TARGET) return undefined;
  const issues = lint.issues.filter((issue) => issue.widgetIds.some((id) => changed.has(id)));
  if (!issues.length) return undefined;
  state.lintNudges += 1;
  return `Layout score ${lint.score}/100 (target ${LINT_TARGET}). Fix these in the widgets you built, then finish again: ${issues
    .slice(0, 6)
    .map((issue) => issue.message)
    .join(' ')}`;
}
