/**
 * Minimal Model Context Protocol server over Streamable HTTP, stateless:
 * every POST carries one JSON-RPC message and gets one JSON reply (no SSE).
 * Only the tools capability is offered.
 */

/** Newest first; the client's version is echoed when supported. */
export const MCP_PROTOCOL_VERSIONS = [
  '2025-11-25',
  '2025-06-18',
  '2025-03-26',
  '2024-11-05',
] as const;

export const JSONRPC_ERRORS = {
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  INTERNAL_ERROR: -32603,
} as const;

type JsonRpcId = string | number;

export interface McpToolDescriptor {
  name: string;
  title?: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: {
    readOnlyHint?: boolean;
    destructiveHint?: boolean;
    idempotentHint?: boolean;
    openWorldHint?: boolean;
  };
}

export interface McpToolResult {
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
}

export interface McpServer {
  info: { name: string; version: string };
  instructions?: string;
  listTools(): McpToolDescriptor[];
  callTool(name: string, args: Record<string, unknown>): Promise<McpToolResult>;
}

/** Protocol error answered as a JSON-RPC error (unknown tool, bad params). */
export class McpProtocolError extends Error {
  constructor(
    readonly code: number,
    message: string,
  ) {
    super(message);
  }
}

export type JsonRpcReply =
  | { jsonrpc: '2.0'; id: JsonRpcId | null; result: unknown }
  | {
      jsonrpc: '2.0';
      id: JsonRpcId | null;
      error: { code: number; message: string };
    };

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function errorReply(
  id: JsonRpcId | null,
  code: number,
  message: string,
): JsonRpcReply {
  return { jsonrpc: '2.0', id, error: { code, message } };
}

export function negotiateVersion(requested: unknown): string {
  return typeof requested === 'string' &&
    (MCP_PROTOCOL_VERSIONS as readonly string[]).includes(requested)
    ? requested
    : MCP_PROTOCOL_VERSIONS[0];
}

/**
 * Handles one JSON-RPC message. Returns null for notifications and client
 * responses, which the transport acknowledges with 202 and no body.
 */
export async function handleMcpMessage(
  message: unknown,
  server: McpServer,
): Promise<JsonRpcReply | null> {
  if (Array.isArray(message))
    return errorReply(
      null,
      JSONRPC_ERRORS.INVALID_REQUEST,
      'Batch requests are not supported',
    );
  if (!isObject(message) || message.jsonrpc !== '2.0')
    return errorReply(null, JSONRPC_ERRORS.INVALID_REQUEST, 'Invalid request');
  const hasId =
    typeof message.id === 'string' || typeof message.id === 'number';
  if (typeof message.method !== 'string') {
    // A response to a server request; this server sends none.
    return null;
  }
  if (!hasId) return null;
  const id = message.id as JsonRpcId;
  const params = isObject(message.params) ? message.params : {};

  try {
    switch (message.method) {
      case 'initialize':
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: negotiateVersion(params.protocolVersion),
            capabilities: { tools: { listChanged: false } },
            serverInfo: server.info,
            ...(server.instructions
              ? { instructions: server.instructions }
              : {}),
          },
        };
      case 'ping':
        return { jsonrpc: '2.0', id, result: {} };
      case 'tools/list':
        return { jsonrpc: '2.0', id, result: { tools: server.listTools() } };
      case 'tools/call': {
        if (typeof params.name !== 'string')
          throw new McpProtocolError(
            JSONRPC_ERRORS.INVALID_PARAMS,
            'Tool name is required',
          );
        if (params.arguments !== undefined && !isObject(params.arguments))
          throw new McpProtocolError(
            JSONRPC_ERRORS.INVALID_PARAMS,
            'Tool arguments must be an object',
          );
        const result = await server.callTool(
          params.name,
          (params.arguments as Record<string, unknown> | undefined) ?? {},
        );
        return { jsonrpc: '2.0', id, result };
      }
      default:
        return errorReply(
          id,
          JSONRPC_ERRORS.METHOD_NOT_FOUND,
          `Method not found: ${message.method}`,
        );
    }
  } catch (error) {
    if (error instanceof McpProtocolError)
      return errorReply(id, error.code, error.message);
    return errorReply(id, JSONRPC_ERRORS.INTERNAL_ERROR, 'Internal error');
  }
}
