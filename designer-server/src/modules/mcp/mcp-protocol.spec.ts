import {
  JSONRPC_ERRORS,
  McpProtocolError,
  handleMcpMessage,
  type McpServer,
} from './mcp-protocol';

function server(overrides: Partial<McpServer> = {}): McpServer {
  return {
    info: { name: 'fine-designer', version: '0.1.0' },
    instructions: 'Hướng dẫn.',
    listTools: () => [
      {
        name: 'list_projects',
        description: 'Projects',
        inputSchema: { type: 'object', properties: {} },
      },
    ],
    callTool: jest.fn((name: string, args: Record<string, unknown>) =>
      Promise.resolve({
        content: [
          { type: 'text' as const, text: `${name}:${JSON.stringify(args)}` },
        ],
      }),
    ),
    ...overrides,
  };
}

describe('handleMcpMessage', () => {
  it('answers initialize with the client version when supported', async () => {
    const reply = await handleMcpMessage(
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2025-06-18', capabilities: {} },
      },
      server(),
    );
    expect(reply).toEqual({
      jsonrpc: '2.0',
      id: 1,
      result: {
        protocolVersion: '2025-06-18',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'fine-designer', version: '0.1.0' },
        instructions: 'Hướng dẫn.',
      },
    });
  });

  it('offers its newest version for an unknown client version', async () => {
    const reply = await handleMcpMessage(
      {
        jsonrpc: '2.0',
        id: 'a',
        method: 'initialize',
        params: { protocolVersion: '1999-01-01' },
      },
      server(),
    );
    expect(reply).toMatchObject({
      result: { protocolVersion: '2025-11-25' },
    });
  });

  it('acknowledges notifications and client responses without a reply', async () => {
    await expect(
      handleMcpMessage(
        { jsonrpc: '2.0', method: 'notifications/initialized' },
        server(),
      ),
    ).resolves.toBeNull();
    await expect(
      handleMcpMessage({ jsonrpc: '2.0', id: 3, result: {} }, server()),
    ).resolves.toBeNull();
  });

  it('rejects batches and malformed messages', async () => {
    await expect(handleMcpMessage([], server())).resolves.toMatchObject({
      id: null,
      error: { code: JSONRPC_ERRORS.INVALID_REQUEST },
    });
    await expect(
      handleMcpMessage({ id: 1, method: 'ping' }, server()),
    ).resolves.toMatchObject({
      error: { code: JSONRPC_ERRORS.INVALID_REQUEST },
    });
  });

  it('lists tools and answers ping', async () => {
    await expect(
      handleMcpMessage({ jsonrpc: '2.0', id: 2, method: 'ping' }, server()),
    ).resolves.toEqual({ jsonrpc: '2.0', id: 2, result: {} });
    const reply = await handleMcpMessage(
      { jsonrpc: '2.0', id: 3, method: 'tools/list' },
      server(),
    );
    expect(reply).toMatchObject({
      result: { tools: [{ name: 'list_projects' }] },
    });
  });

  it('calls a tool with its arguments', async () => {
    const instance = server();
    const reply = await handleMcpMessage(
      {
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: { name: 'search_tags', arguments: { query: 'P101' } },
      },
      instance,
    );
    expect(instance.callTool).toHaveBeenCalledWith('search_tags', {
      query: 'P101',
    });
    expect(reply).toMatchObject({
      result: { content: [{ text: 'search_tags:{"query":"P101"}' }] },
    });
  });

  it('maps invalid params, unknown methods and failures to JSON-RPC errors', async () => {
    await expect(
      handleMcpMessage(
        {
          jsonrpc: '2.0',
          id: 5,
          method: 'tools/call',
          params: { name: 'x', arguments: [] },
        },
        server(),
      ),
    ).resolves.toMatchObject({
      error: { code: JSONRPC_ERRORS.INVALID_PARAMS },
    });
    await expect(
      handleMcpMessage(
        { jsonrpc: '2.0', id: 6, method: 'resources/list' },
        server(),
      ),
    ).resolves.toMatchObject({
      error: { code: JSONRPC_ERRORS.METHOD_NOT_FOUND },
    });
    await expect(
      handleMcpMessage(
        { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'x' } },
        server({
          callTool: () =>
            Promise.reject(
              new McpProtocolError(
                JSONRPC_ERRORS.INVALID_PARAMS,
                'Unknown tool: x',
              ),
            ),
        }),
      ),
    ).resolves.toEqual({
      jsonrpc: '2.0',
      id: 7,
      error: {
        code: JSONRPC_ERRORS.INVALID_PARAMS,
        message: 'Unknown tool: x',
      },
    });
    await expect(
      handleMcpMessage(
        { jsonrpc: '2.0', id: 8, method: 'tools/call', params: { name: 'x' } },
        server({ callTool: () => Promise.reject(new Error('secret detail')) }),
      ),
    ).resolves.toEqual({
      jsonrpc: '2.0',
      id: 8,
      error: { code: JSONRPC_ERRORS.INTERNAL_ERROR, message: 'Internal error' },
    });
  });
});
