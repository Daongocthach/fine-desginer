import { BadGatewayException } from '@nestjs/common';

/** Reading chat completion choices of the AI gateway (text, native tool calls, cut replies). */

export interface NativeCall {
  id: string;
  name: string;
  arguments: unknown;
}

export interface GatewayChoice {
  message?: {
    content?: unknown;
    tool_calls?: {
      id?: unknown;
      function?: { name?: unknown; arguments?: unknown };
    }[];
  };
  finish_reason?: string;
}

/** Gemini through 9Router reports "max_tokens" instead of "length". */
export function isCut(choice: GatewayChoice | undefined) {
  return (
    choice?.finish_reason === 'length' || choice?.finish_reason === 'max_tokens'
  );
}

/**
 * The reply text, or the JSON protocol for native tool calls: models such as
 * Gemini through 9Router sometimes answer with `tool_calls` and no content.
 */
export function replyContent(choice: GatewayChoice | undefined): string {
  const content = choice?.message?.content;
  if (typeof content === 'string' && content.trim()) return content;
  const calls = (choice?.message?.tool_calls ?? [])
    .map((call) => call.function)
    .filter((call) => typeof call?.name === 'string' && call.name);
  return calls.length
    ? JSON.stringify({
        action: 'tools',
        calls: calls.map((call) => ({
          name: call!.name,
          arguments: call!.arguments,
        })),
      })
    : '';
}

/** Text and tool calls of a native tool-calling reply (ids made up when missing). */
export function nativeReply(choice: GatewayChoice | undefined) {
  const content = choice?.message?.content;
  const toolCalls: NativeCall[] = (choice?.message?.tool_calls ?? [])
    .filter((call) => typeof call.function?.name === 'string' && call.function.name)
    .map((call, index) => ({
      id: typeof call.id === 'string' && call.id ? call.id : `call_${index}`,
      name: call.function!.name as string,
      arguments: call.function!.arguments,
    }));
  return { content: typeof content === 'string' ? content.trim() : '', toolCalls };
}

/** Completion of a native tool-calling request: text and/or calls; an empty reply is retried once. */
export async function nativeCompletion(
  first: GatewayChoice | undefined,
  ask: () => Promise<GatewayChoice | undefined>,
  model: string,
): Promise<{ content: string; model: string; toolCalls?: NativeCall[] }> {
  let choice = first;
  const empty = () => !nativeReply(choice).content && !nativeReply(choice).toolCalls.length;
  if (empty() && !isCut(choice)) choice = await ask();
  if (isCut(choice))
    throw new BadGatewayException('Kết quả bị cắt do giới hạn token. Hãy chia yêu cầu thành các phần nhỏ.');
  // Still empty: the agent loop asks again (it counts these as format errors).
  const reply = nativeReply(choice);
  return { content: reply.content, model, ...(reply.toolCalls.length ? { toolCalls: reply.toolCalls } : {}) };
}
