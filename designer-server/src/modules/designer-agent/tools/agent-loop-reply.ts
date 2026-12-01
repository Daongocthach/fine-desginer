import { BadGatewayException, BadRequestException, HttpException } from '@nestjs/common';

/** Parsing of model replies for the agent loop (JSON protocol and native calls). */

/** Replies that end the turn, including the names models use for "final". */
export const FINISH_ACTIONS = new Set(['final', 'finish', 'done', 'complete']);

export interface ToolCall {
  /** Native tool call id, answered by a `tool` message. */
  id?: string;
  tool: string;
  args: unknown;
}

export interface AgentOutline {
  title: string;
  regions: { name: string; content: string }[];
  notes?: string;
}

/**
 * Rebalances the brackets of a JSON object some models get wrong in long
 * replies (e.g. `}}]}]` closing a big HTML widget): a closer of an outer
 * container first closes the open ones inside it, a closer with no open
 * container is dropped, missing closers are appended and text after the
 * object is cut. Strings are kept as they are.
 */
export function repairJsonBrackets(text: string): string {
  const start = text.indexOf('{');
  if (start < 0) return text;
  const closer: Record<string, string> = { '{': '}', '[': ']' };
  const open: string[] = [];
  let out = '';
  let inString = false;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (inString) {
      out += char;
      if (char === '\\') out += text[++index] ?? '';
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '{' || char === '[') open.push(char);
    else if (char === '}' || char === ']') {
      const at = open.lastIndexOf(char === '}' ? '{' : '[');
      if (at < 0) continue;
      while (open.length - 1 > at) out += closer[open.pop()!];
      open.pop();
      out += char;
      if (!open.length) return out;
      continue;
    }
    out += char;
  }
  if (inString) out += '"';
  while (open.length) out += closer[open.pop()!];
  return out;
}

export function parseReply(content: string): Record<string, unknown> {
  const text = content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    // Some models add prose around the object.
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0) throw new BadGatewayException('AI trả JSON lỗi.');
    try {
      raw = JSON.parse(text.slice(start, end + 1));
    } catch {
      // ...or misplace brackets in long replies.
      try {
        raw = JSON.parse(repairJsonBrackets(text));
      } catch {
        throw new BadGatewayException('AI trả JSON lỗi.');
      }
    }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new BadGatewayException('AI trả phản hồi không hợp lệ.');
  return raw as Record<string, unknown>;
}

/** Accepts {tool,args} and the OpenAI-like {name,arguments} (arguments may be a JSON string). */
export function toolCall(value: unknown): ToolCall {
  const call =
    value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const name = call.tool ?? call.name ?? call.function;
  let args = call.args ?? call.arguments ?? call.parameters;
  if (typeof args === 'string') {
    const text = args;
    try {
      args = JSON.parse(text.trim() || '{}');
    } catch {
      try {
        args = JSON.parse(repairJsonBrackets(text));
      } catch {
        // The tool reports the missing arguments.
      }
    }
  }
  return {
    ...(typeof call.id === 'string' ? { id: call.id } : {}),
    tool: typeof name === 'string' ? name.trim() : '',
    args,
  };
}

export function errorText(error: unknown) {
  if (error instanceof HttpException) {
    const response = error.getResponse();
    const message =
      typeof response === 'object' && response && 'message' in response
        ? (response as { message: unknown }).message
        : error.message;
    return (Array.isArray(message) ? message.join('; ') : String(message)).slice(0, 800);
  }
  return error instanceof Error ? error.message.slice(0, 800) : 'Lỗi không xác định';
}

export function isToolError(error: unknown) {
  return error instanceof BadRequestException || error instanceof HttpException;
}

/** Outline from a propose_outline call or an {"action":"outline"} reply. */
export function parseOutline(value: unknown): AgentOutline {
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 200) : '';
  const regions = (Array.isArray(raw.regions) ? raw.regions : Array.isArray(raw.sections) ? raw.sections : [])
    .map((item: unknown) => {
      const region = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
      const name = String(region.name ?? region.title ?? '').trim().slice(0, 120);
      const content = String(region.content ?? region.description ?? '').trim().slice(0, 600);
      return { name, content };
    })
    .filter((region) => region.name)
    .slice(0, 20);
  if (!title || !regions.length)
    throw new BadRequestException('Outline needs a title and at least one region {name, content}.');
  const notes = typeof raw.notes === 'string' && raw.notes.trim() ? raw.notes.trim().slice(0, 800) : undefined;
  return { title, regions, ...(notes ? { notes } : {}) };
}

/** Outline as chat text, kept in the conversation history for the approval turn. */
export function outlineText(outline: AgentOutline) {
  return [
    `Dàn ý: ${outline.title}`,
    ...outline.regions.map((region, index) => `${index + 1}. ${region.name}: ${region.content}`),
    ...(outline.notes ? [`Ghi chú: ${outline.notes}`] : []),
  ].join('\n');
}
