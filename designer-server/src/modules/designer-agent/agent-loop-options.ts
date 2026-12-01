import type { AgentGatewayService } from './agent-gateway.service';
import { classifyIntent } from './tools/agent-intent';
import type { AgentDraft } from './tools/agent-draft';

/**
 * Per-request settings of the agent loop: the tool groups the request needs,
 * the tool protocol of the model and whether it reads images (visual review).
 * Gateway test doubles without these methods get the JSON protocol, no vision.
 */
export async function loopOptions(
  gateway: Partial<Pick<AgentGatewayService, 'toolProtocol' | 'modelReadsImages'>>,
  dto: { prompt: string; model?: string; images?: string[]; outlineFirst?: boolean },
  history: { role: string; content: string }[],
  draft: AgentDraft,
  signal: AbortSignal,
) {
  const intent = classifyIntent({
    prompt: dto.prompt,
    history,
    hasImages: Boolean(dto.images?.length),
    widgetTypes: draft.widgets.map((widget) => widget.type),
  });
  const protocol =
    typeof gateway.toolProtocol === 'function' ? gateway.toolProtocol(dto.model) : ('json' as const);
  const vision =
    intent.features.has('build') && typeof gateway.modelReadsImages === 'function'
      ? await gateway.modelReadsImages(dto.model, signal)
      : false;
  return { intent, protocol, vision, outlineFirst: dto.outlineFirst !== false };
}
