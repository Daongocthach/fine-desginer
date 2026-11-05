import type { AgentToolContext } from './agent-tool.types';
import type { AgentStep } from './agent-loop';
import { compact } from './model-format';
import {
  RENDER_PREVIEW_CACHE,
  RENDER_PREVIEW_TOOL,
  type RenderPreviewState,
} from './render-preview';

/** Invalid overrides fall back to the default model-call budget. */
export function agentStepLimit(fallback: number): number {
  const value = Number(process.env.AI_AGENT_MAX_STEPS);
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

/**
 * Conversation storage retains imageNames only, and history is text-only.
 * Keep data URLs in this run's memory, on exactly the latest user message.
 * Follow-up chat turns must supply their reference images again.
 */
export function attachReferenceImages(messages: unknown[], images?: string[]) {
  if (!images?.length) return;
  type Message = { role: string; content: unknown };
  const history = messages as Message[];
  for (const message of history) {
    if (!Array.isArray(message.content)) continue;
    message.content = (message.content as { type: string; text?: string }[])
      .filter((part) => part.type === 'text')
      .map((part) => part.text ?? '')
      .join('\n');
  }
  const latest = history.findLast((message) => message.role === 'user');
  if (latest)
    latest.content = [
      { type: 'text', text: String(latest.content) },
      ...images.map((url) => ({ type: 'image_url', image_url: { url } })),
    ];
}

export function formatResult(value: unknown) {
  return JSON.stringify(compact(value)) ?? 'null';
}

export function stepSummary(tool: string, result: unknown) {
  if (!result || typeof result !== 'object') return tool;
  const value = result as Record<string, unknown>;
  for (const key of [
    'ids',
    'created',
    'bound',
    'removed',
    'deleted',
    'tags',
    'linked',
    'series',
  ])
    if (Array.isArray(value[key]))
      return `${tool}: ${(value[key] as unknown[]).length}`;
  if (typeof value.total === 'number') return `${tool}: ${value.total}`;
  if (typeof value.score === 'number') return `${tool}: điểm ${value.score}`;
  return tool;
}

/** Only references and the latest successful render are ever resent. */
export function previewImages(tools: AgentToolContext, references?: string[]) {
  const preview = tools.cache.get(RENDER_PREVIEW_CACHE) as
    RenderPreviewState | undefined;
  // Gateway accepts reference images only for a model it detects as vision capable.
  return [...(references ?? []), ...(preview?.image ? [preview.image] : [])];
}

export async function previewBeforeFinal(
  tools: AgentToolContext,
  references: string[] | undefined,
  push: (text: string) => void,
  record: (step: AgentStep) => void,
) {
  if (!references?.length) return false;
  const preview = tools.cache.get(RENDER_PREVIEW_CACHE) as
    RenderPreviewState | undefined;
  if (preview?.snapshot === JSON.stringify(tools.draft.document)) return false;
  const result = await RENDER_PREVIEW_TOOL.run({}, tools);
  record({ tool: 'render_preview', ok: true, summary: 'render_preview' });
  push(`RESULT render_preview: ${JSON.stringify(result)}`);
  return true;
}
