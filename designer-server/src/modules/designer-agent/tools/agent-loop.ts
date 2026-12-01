import { BadGatewayException, HttpException } from '@nestjs/common';
import {
  agentStepLimit,
  attachReferenceImages,
  formatResult,
  previewBeforeFinal,
  previewImages,
  stepSummary,
} from './agent-loop-context';
import type { AgentIntent } from './agent-intent';
import {
  ASK_TOOL,
  OUTLINE_TOOL,
  agentSystemPrompt,
  nativeTools,
  type ToolProtocol,
} from './agent-loop-prompt';
import {
  FINISH_ACTIONS,
  errorText,
  isToolError,
  outlineText,
  parseOutline,
  parseReply,
  toolCall,
  type AgentOutline,
  type ToolCall,
} from './agent-loop-reply';
import { lintNudge, visualReview, type ReviewState } from './agent-loop-review';
import type { AgentDraft } from './agent-draft';
import { resolveToolName, runTool, type AgentToolContext } from './agent-tools';
import { IdAliases, compact, startContext } from './model-format';
import { lintScreen, type LintReport } from './screen-lint';

export { agentSystemPrompt } from './agent-loop-prompt';
export { repairJsonBrackets } from './agent-loop-reply';
export type { AgentOutline } from './agent-loop-reply';

/**
 * Tool-using design agent. The model reads the project through read-only
 * tools and edits a draft through proposal tools; nothing is stored here.
 * Two protocols: a plain JSON reply format any chat model can follow (local
 * models included), and native tool calls for models that support them.
 */

export const AGENT_LOOP_PROTOCOL_VERSION = '5.0';
/** Model replies per request (tool rounds + final + repairs). */
export const MAX_AGENT_STEPS = 24;
/** Budget of a screen build (layout, review and fixes). */
export const MAX_BUILD_STEPS = 32;
/** Tool calls per reply. */
const MAX_CALLS_PER_STEP = 10;
/** Tool-result messages kept whole; older ones are shortened (they are resent on every step). */
const KEEP_RESULTS = 4;
const OLD_RESULT_CHARS = 2000;
const MAX_REPAIRS = 2;
/** Lint rules the agent must fix in its own widgets before finishing. */
const MUST_FIX_RULES = new Set([
  'missing-pipes',
  'widget-choice',
  'out-of-bounds',
  'empty-3d',
  'overlap',
  'small-font',
  'text-overflow',
  'duplicate-name',
]);

export interface AgentStep {
  tool: string;
  ok: boolean;
  summary: string;
}

export interface NativeToolCall {
  id: string;
  name: string;
  arguments: unknown;
}

export interface CompleteFn {
  (
    messages: unknown[],
    options: {
      maxTokens: number;
      signal: AbortSignal;
      tools?: ReturnType<typeof nativeTools>;
    },
  ): Promise<{ content: string; model: string; toolCalls?: NativeToolCall[] }>;
}

export interface AgentLoopInput {
  prompt: string;
  history: { role: 'user' | 'assistant'; content: string }[];
  images?: string[];
  skills: { name: string; instructions: string }[];
  draft: AgentDraft;
  tools: AgentToolContext;
  complete: CompleteFn;
  signal: AbortSignal;
  /** Throws when the draft cannot be saved; returns warnings otherwise. */
  validate: () => Promise<string[]>;
  /** Applies a reply in the older single-shot format ({operations:[...]}). */
  applyLegacy: (operations: unknown) => Promise<void>;
  onStep?: (step: AgentStep) => void;
  /** JSON reply protocol (default) or native tool calls. */
  protocol?: ToolProtocol;
  /** Tool groups of the request; every group when absent. */
  intent?: AgentIntent;
  /** Ask for an outline before building a new screen (default on). */
  outlineFirst?: boolean;
  /** The model reads images: enables the visual self-review of builds. */
  vision?: boolean;
}

export type AgentLoopResult =
  | { kind: 'answer'; message: string; model: string; steps: AgentStep[] }
  | { kind: 'outline'; message: string; model: string; steps: AgentStep[]; outline: AgentOutline }
  | {
      kind: 'proposal';
      message: string;
      model: string;
      steps: AgentStep[];
      warnings: string[];
      lint: LintReport;
    };

type Message = { role: string; content?: unknown; tool_call_id?: string; tool_calls?: unknown[] };

export async function runAgentLoop(input: AgentLoopInput): Promise<AgentLoopResult> {
  const native = input.protocol === 'native';
  const build = Boolean(input.intent?.features.has('build'));
  const steps: AgentStep[] = [];
  const record = (step: AgentStep) => {
    steps.push(step);
    input.onStep?.(step);
  };
  const ids = new IdAliases();
  const request = ids.text(JSON.stringify(compact(await startContext(input.prompt, input.tools))));
  const options = { protocol: input.protocol, intent: input.intent, outlineFirst: input.outlineFirst };
  const messages: Message[] = [
    { role: 'system', content: agentSystemPrompt(input.skills, options) },
    ...input.history.slice(-8).map((message) => ({
      role: message.role,
      content: message.content.slice(0, message.role === 'assistant' ? 4000 : 2000),
    })),
    { role: 'user', content: request },
  ];
  const tools = native ? nativeTools(input.intent, input.outlineFirst !== false) : undefined;
  /** Indexes of tool-result messages, to shorten the old ones. */
  const results: number[] = [];
  const shortenOld = () => {
    const keep = native ? results.slice(-KEEP_RESULTS * 3) : results.slice(-KEEP_RESULTS);
    for (const index of results) {
      if (keep.includes(index)) continue;
      const message = messages[index] as { content: string };
      if (message.content.length > OLD_RESULT_CHARS)
        message.content = `${message.content.slice(0, OLD_RESULT_CHARS)}… (kết quả cũ đã rút gọn)`;
    }
  };
  /** Tool outputs: one user message (JSON protocol) or one `tool` message per call id. */
  const pushOutputs = (outputs: { id?: string; text: string }[]) => {
    if (native && outputs.every((output) => output.id)) {
      for (const output of outputs) {
        results.push(messages.length);
        messages.push({ role: 'tool', tool_call_id: output.id, content: ids.text(output.text) });
      }
    } else {
      results.push(messages.length);
      messages.push({ role: 'user', content: ids.text(outputs.map((output) => output.text).join('\n')) });
    }
    shortenOld();
  };
  const pushResults = (content: string) => pushOutputs([{ text: content }]);
  const note = (content: string) => messages.push({ role: 'user', content: ids.text(content) });
  const humanize = (text: string) =>
    ids.humanize(text, (id) => {
      const widget = input.draft.widgets.find((item) => item.id === id);
      if (widget) return widget.name;
      const tags = input.tools.cache.get('tags') as { id: string; name: string }[] | undefined;
      return tags?.find((tag) => tag.id === id)?.name ?? input.draft.pendingTags.get(id)?.name;
    });

  let model = '';
  let repairs = 0;
  let lintRepairs = 0;
  let formatErrors = 0;
  const review: ReviewState = { visualReviews: 0, lintNudges: 0 };
  const maxSteps = agentStepLimit(build ? MAX_BUILD_STEPS : MAX_AGENT_STEPS);
  for (let step = 0; step < maxSteps; step += 1) {
    input.signal.throwIfAborted();
    const last = step === maxSteps - 1;
    if (step >= maxSteps - 2)
      note(
        native
          ? 'Only two or fewer model calls remain. Finish now (finish tool, or plain text if nothing changed).'
          : 'Only two or fewer model calls remain. Finish now with {"action":"final",...} (or "answer" if nothing changed).',
      );
    if (last) await previewBeforeFinal(input.tools, input.images, pushResults, record);
    attachReferenceImages(messages, previewImages(input.tools, input.images));
    const result = await input.complete(messages, {
      maxTokens: 8000,
      signal: input.signal,
      ...(tools ? { tools } : {}),
    });
    model = result.model;

    let reply: Record<string, unknown>;
    if (native && result.toolCalls?.length) {
      const calls = result.toolCalls.slice(0, MAX_CALLS_PER_STEP);
      messages.push({
        role: 'assistant',
        ...(result.content.trim() ? { content: result.content.slice(0, 2000) } : { content: null }),
        tool_calls: calls.map((call) => ({
          id: call.id,
          type: 'function',
          function: {
            name: call.name,
            arguments: typeof call.arguments === 'string' ? call.arguments : JSON.stringify(call.arguments ?? {}),
          },
        })),
      });
      reply = {
        action: 'tools',
        calls: calls.map((call) => {
          const parsed = toolCall({ id: call.id, name: call.name, arguments: call.arguments });
          return { ...parsed, args: ids.resolve(parsed.args) };
        }),
      };
    } else if (native && !result.content.trim()) {
      if (++formatErrors > 2) throw new BadGatewayException('Model không trả nội dung.');
      note('Your reply was empty. Call the tools you need, or call finish.');
      continue;
    } else if (native) {
      // Plain text ends the turn: the summary of a proposal or an answer.
      messages.push({ role: 'assistant', content: result.content.slice(0, 4000) });
      reply = { action: input.draft.hasChanges() ? 'final' : 'answer', message: result.content };
    } else {
      const assistant = { role: 'assistant', content: result.content.slice(0, 4000) };
      messages.push(assistant);
      try {
        const parsed = parseReply(result.content);
        reply = ids.resolve(parsed) as Record<string, unknown>;
        // Only the JSON is resent on later steps, not prose or whitespace around it.
        assistant.content = JSON.stringify(parsed).slice(0, 4000);
      } catch (error) {
        if (++formatErrors > 2) throw error;
        note('Your reply was not one valid JSON object. Reply again using the documented format only.');
        continue;
      }
    }

    // Older single-shot replies still work.
    if (!reply.action && Array.isArray(reply.operations)) {
      try {
        await input.applyLegacy(reply.operations);
        record({ tool: 'operations', ok: true, summary: `operations: ${reply.operations.length}` });
        reply = { action: 'final', message: reply.assistantMessage };
      } catch (error) {
        note(`Rejected: ${errorText(error)}. Use the tools instead.`);
        continue;
      }
    }

    let action = typeof reply.action === 'string' ? reply.action.trim() : '';
    if (FINISH_ACTIONS.has(action)) action = 'final';
    // {"action":"read_widgets","args":{...}}: the tool name given as the action.
    if (!['final', 'tool', 'tools', 'ask', 'answer', 'outline', ''].includes(action) && resolveToolName(action)) {
      reply = { action: 'tools', calls: [{ tool: action, args: reply.args }] };
      action = 'tools';
    }
    if (action === 'tool' || action === 'tools') {
      const listed: unknown[] = Array.isArray(reply.calls) ? reply.calls : reply.tool || reply.name ? [reply] : [];
      let calls: ToolCall[] = listed.slice(0, MAX_CALLS_PER_STEP).map(toolCall);
      // Control calls: "final"/finish, ask_user and propose_outline end the turn.
      const control = calls.filter(
        (call) => FINISH_ACTIONS.has(call.tool) || call.tool === ASK_TOOL || call.tool === OUTLINE_TOOL,
      );
      calls = calls.filter((call) => !control.includes(call));
      const finish = control.find((call) => FINISH_ACTIONS.has(call.tool));
      const ask = control.find((call) => call.tool === ASK_TOOL);
      const outline = control.find((call) => call.tool === OUTLINE_TOOL);
      if (!calls.length && !control.length) {
        note(native ? 'No tool calls found.' : 'No tool calls found. Use {"action":"tools","calls":[...]}');
        continue;
      }
      const outputs: { id?: string; text: string }[] = [];
      let failed = false;
      for (const { id, tool: name, args } of calls) {
        input.signal.throwIfAborted();
        try {
          const output = await runTool(name, args, input.tools);
          record({ tool: name, ok: true, summary: stepSummary(name, output) });
          outputs.push({ id, text: `RESULT ${name}: ${formatResult(output)}` });
        } catch (error) {
          if (!isToolError(error)) throw error;
          failed = true;
          record({ tool: name || '?', ok: false, summary: `${name}: ${errorText(error)}` });
          outputs.push({ id, text: `ERROR ${name}: ${errorText(error)}` });
        }
      }
      // Every native call id needs an answer, control calls included.
      for (const call of control)
        outputs.push({ id: call.id, text: failed ? `NOT DONE ${call.tool}: a call failed; fix it first.` : `OK ${call.tool}` });
      const controlArgs = (call?: ToolCall) =>
        call?.args && typeof call.args === 'object' ? (call.args as Record<string, unknown>) : {};
      if (failed || !control.length) {
        pushOutputs(outputs);
        if (failed && control.length && !native)
          note('Not finished because a call failed. Fix it, then reply {"action":"final",...}.');
        continue;
      }
      pushOutputs(outputs);
      if (outline) reply = { action: 'outline', ...controlArgs(outline) };
      else if (ask) reply = { action: 'ask', question: controlArgs(ask).question };
      else reply = { action: 'final', message: controlArgs(finish).message ?? reply.message };
      action = String(reply.action);
    }

    if (action === 'outline') {
      if (input.draft.hasChanges()) {
        // An outline after edits is just the summary of the proposal.
        reply = { action: 'final', message: reply.message ?? reply.title };
        action = 'final';
      } else {
        try {
          const outline = parseOutline(reply);
          record({ tool: OUTLINE_TOOL, ok: true, summary: `${OUTLINE_TOOL}: ${outline.regions.length}` });
          return { kind: 'outline', message: humanize(outlineText(outline)), model, steps, outline };
        } catch (error) {
          note(`${errorText(error)} Send the outline again.`);
          continue;
        }
      }
    }

    if (action === 'ask' || action === 'answer') {
      const message = humanize(String(reply.question ?? reply.message ?? '').trim());
      if (!message) {
        note('Empty message. Reply again.');
        continue;
      }
      if (!input.draft.hasChanges()) return { kind: 'answer', message: message.slice(0, 4000), model, steps };
      // Changes were made: a question ends the turn with the proposal so far.
      reply = { action: 'final', message };
      action = 'final';
    }

    if (action === 'final') {
      if (!last && (await previewBeforeFinal(input.tools, input.images, pushResults, record))) continue;
      if (
        !last &&
        !input.images?.length &&
        (await visualReview(input.tools, { vision: input.vision, build }, review, pushResults, record))
      )
        continue;
      const message = humanize(String(reply.message ?? '').trim()).slice(0, 2000) || 'Đã tạo đề xuất.';
      if (!input.draft.hasChanges()) return { kind: 'answer', message, model, steps };
      try {
        const warnings = await input.validate();
        const lint = lintScreen(input.draft.document, input.draft.screen);
        // Repair only issues involving widgets changed by this request.
        const changed = input.draft.changedWidgetIds();
        const mustFix = lint.issues.filter(
          (issue) => MUST_FIX_RULES.has(issue.rule) && issue.widgetIds.some((id) => changed.has(id)),
        );
        if (mustFix.length && lintRepairs < MAX_REPAIRS && !last) {
          lintRepairs += 1;
          record({ tool: 'lint_screen', ok: false, summary: mustFix.map((issue) => issue.rule).join(', ') });
          note(
            `Not finished: ${mustFix.map((issue) => issue.message).join(' ')} Fix only the changed widgets with tools, preserving unrelated widgets, then reply final again.`,
          );
          continue;
        }
        const nudge = last ? undefined : lintNudge(lint, changed, { build }, review);
        if (nudge) {
          record({ tool: 'lint_screen', ok: false, summary: `lint_screen: điểm ${lint.score}` });
          note(nudge);
          continue;
        }
        return { kind: 'proposal', message, model, steps, warnings, lint };
      } catch (error) {
        if (!(error instanceof HttpException) || repairs >= MAX_REPAIRS || last) throw error;
        repairs += 1;
        record({ tool: 'validate', ok: false, summary: errorText(error) });
        note(`The draft cannot be saved: ${errorText(error)}. Fix it with tools, then reply final again.`);
        continue;
      }
    }

    note(native ? 'Use the tools, or reply with plain text to finish.' : 'Unknown "action". Use tools, ask, answer or final.');
  }
  throw new BadGatewayException('AI không hoàn tất trong giới hạn bước. Hãy chia yêu cầu nhỏ hơn.');
}
