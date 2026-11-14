import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '../../database/prisma.service';
import type { DesignerAgentService } from '../designer-agent/designer-agent.service';
import { AGENT_TOOLS } from '../designer-agent/tools/agent-tools';
import { McpProtocolError } from './mcp-protocol';
import { McpToolsService, type McpCaller } from './mcp-tools.service';

const projectId = '10000000-0000-4000-8000-000000000001';
const screenId = '20000000-0000-4000-8000-000000000001';
const widgetId = '50000000-0000-4000-8000-000000000001';
const tagId = '40000000-0000-4000-8000-000000000001';

function caller(scope: 'READ' | 'WRITE', role = 'ENGINEER'): McpCaller {
  return {
    user: {
      id: 'user-id',
      username: 'engineer',
      role,
      permissions: ['designer.access'],
      sessionId: 'pat:t',
    },
    scope,
    tokenId: 't',
  };
}

function workspace() {
  const widget = { id: widgetId, name: 'P101', type: 'PUMP', bindings: [] };
  const draft = {
    screen: { id: screenId, projectId, width: 1920, height: 1080 },
    widgets: [structuredClone(widget)],
    tagOperations: [] as unknown[],
    screenOperations: [] as unknown[],
    hasChanges: jest.fn(() => false),
  };
  return {
    context: { screen: { id: screenId, projectId, designVersion: 3 } },
    base: { widgets: [widget] },
    draft,
    tools: { cache: new Map([['stale', 1]]) },
  };
}

function setup(permission: string | null = 'EDIT') {
  const ws = workspace();
  const prisma = {
    screen: {
      findUnique: jest.fn().mockResolvedValue({ projectId, designVersion: 3 }),
      findMany: jest
        .fn()
        .mockResolvedValue([{ id: screenId, name: 'Tổng quan' }]),
    },
    project: { count: jest.fn().mockResolvedValue(1), findMany: jest.fn() },
    projectMember: {
      findUnique: jest
        .fn()
        .mockResolvedValue(permission ? { permission } : null),
    },
  };
  const agent = {
    createWorkspace: jest.fn().mockResolvedValue(ws),
    reviewWorkspace: jest.fn().mockResolvedValue({
      baseVersion: 3,
      warnings: [],
      operations: [
        { type: 'UPDATE_WIDGET', widgetId, widget: ws.draft.widgets[0] },
      ],
      tagOperations: [],
      normalizedProposal: { design: { widgets: ws.draft.widgets } },
      lint: {
        score: 90,
        counts: { error: 0, warning: 1, info: 0 },
        issues: [],
      },
    }),
    apply: jest.fn().mockResolvedValue({ designVersion: 4 }),
  };
  const events = { emit: jest.fn() };
  const audit = { log: jest.fn() };
  const service = new McpToolsService(
    prisma as unknown as PrismaService,
    agent as unknown as DesignerAgentService,
    events as never,
    audit as never,
  );
  return { service, prisma, agent, events, audit, ws };
}

function output(result: { content: Array<{ text: string }> }) {
  return JSON.parse(result.content[0].text) as Record<string, unknown>;
}

afterEach(() => jest.restoreAllMocks());

describe('McpToolsService', () => {
  it('lists only read tools for a READ token', () => {
    const { service } = setup();
    const names = service.descriptors('READ').map((tool) => tool.name);
    expect(names).toEqual(
      expect.arrayContaining(['list_projects', 'list_screens', 'search_tags']),
    );
    expect(names).not.toEqual(expect.arrayContaining(['bind_tags']));
    expect(names).not.toContain('apply_changes');
    expect(names.filter((name) => name === 'list_screens')).toHaveLength(1);
    const write = service.descriptors('WRITE').map((tool) => tool.name);
    expect(write).toEqual(
      expect.arrayContaining(['bind_tags', 'preview_changes', 'apply_changes']),
    );
  });

  it('refuses write tools to a READ token and unknown tools', async () => {
    const { service } = setup();
    await expect(
      service.call(caller('READ'), 'bind_tags', { screenId }),
    ).rejects.toThrow(/WRITE access token/);
    await expect(
      service.call(caller('WRITE'), 'drop_database', {}),
    ).rejects.toBeInstanceOf(McpProtocolError);
  });

  it('hides projects the user is not a member of', async () => {
    const { service } = setup(null);
    const result = await service.call(caller('READ'), 'list_screens', {
      projectId,
    });
    expect(result).toEqual({
      content: [{ type: 'text', text: 'Không tìm thấy dự án.' }],
      isError: true,
    });
  });

  it('validates ids before touching the database', async () => {
    const { service, prisma } = setup();
    const result = await service.call(caller('READ'), 'search_tags', {
      screenId: 'not-a-uuid',
    });
    expect(result.isError).toBe(true);
    expect(prisma.screen.findUnique).not.toHaveBeenCalled();
  });

  it('runs a read tool for a VIEW member without the screenId argument', async () => {
    const { service, agent, ws } = setup('VIEW');
    const run = jest
      .spyOn(AGENT_TOOLS.get('search_tags')!, 'run')
      .mockResolvedValue({ total: 1, items: [{ id: tagId }] });
    const result = await service.call(caller('READ'), 'search_tags', {
      screenId,
      query: 'P101',
    });
    expect(result.isError).toBeUndefined();
    expect(output(result)).toEqual({ total: 1, items: [{ id: tagId }] });
    expect(run).toHaveBeenCalledWith({ query: 'P101' }, ws.tools);
    expect(ws.tools.cache.size).toBe(0);
    expect(agent.createWorkspace).toHaveBeenCalledWith(screenId);
  });

  it('requires EDIT for draft tools, also capping OPERATOR members', async () => {
    const viewer = setup('VIEW');
    const run = jest.spyOn(AGENT_TOOLS.get('bind_tags')!, 'run');
    await expect(
      viewer.service.call(caller('WRITE'), 'bind_tags', { screenId }),
    ).resolves.toMatchObject({ isError: true });
    const operator = setup('EDIT');
    await expect(
      operator.service.call(caller('WRITE', 'OPERATOR'), 'bind_tags', {
        screenId,
      }),
    ).resolves.toMatchObject({
      content: [{ text: 'Cần quyền sửa (EDIT) dự án.' }],
      isError: true,
    });
    expect(run).not.toHaveBeenCalled();
  });

  it('saves the changes of a design tool right away', async () => {
    const { service, agent, events, audit, ws } = setup('EDIT');
    jest.spyOn(AGENT_TOOLS.get('bind_tags')!, 'run').mockImplementation(() => {
      ws.draft.widgets[0].bindings = [{ tagId, property: 'running' }] as never;
      ws.draft.hasChanges.mockReturnValue(true);
      return Promise.resolve({ bound: 1 });
    });
    const bound = output(
      await service.call(caller('WRITE'), 'bind_tags', {
        screenId,
        bindings: [{ widgetId, property: 'running', tagId }],
      }),
    );
    expect(bound).toMatchObject({
      result: { bound: 1 },
      saved: { applied: true, operations: 1 },
    });
    expect(bound).not.toHaveProperty('draft');
    expect(agent.apply).toHaveBeenCalledWith(
      screenId,
      'user-id',
      expect.objectContaining({
        baseVersion: 3,
        operations: [
          expect.objectContaining({ type: 'UPDATE_WIDGET', widgetId }),
        ],
      }),
    );
    expect(events.emit).toHaveBeenCalledWith({
      projectId,
      scope: 'design',
      screenId,
    });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'mcp.apply',
        projectId,
        target: screenId,
        detail: expect.objectContaining({ tokenId: 't' }),
      }),
    );
    // Nothing is left to review.
    await expect(
      service.call(caller('WRITE'), 'apply_changes', { screenId }),
    ).resolves.toMatchObject({ isError: true });
  });

  it('keeps a draft when saving fails, so the client can fix it', async () => {
    const { service, agent, ws } = setup('EDIT');
    agent.apply.mockRejectedValueOnce(new BadRequestException('Sai cấu hình'));
    jest.spyOn(AGENT_TOOLS.get('bind_tags')!, 'run').mockImplementation(() => {
      ws.draft.hasChanges.mockReturnValue(true);
      return Promise.resolve({ bound: 1 });
    });
    const failed = output(
      await service.call(caller('WRITE'), 'bind_tags', {
        screenId,
        bindings: [],
      }),
    );
    expect(failed).toMatchObject({
      notSaved: 'Sai cấu hình',
      draft: { widgets: { added: 0, updated: 0, removed: 0 } },
    });
    // The next change saves the whole draft.
    const saved = output(
      await service.call(caller('WRITE'), 'bind_tags', {
        screenId,
        bindings: [],
      }),
    );
    expect(saved).toMatchObject({ saved: { applied: true } });
  });

  it('keeps tag deletions as a draft until the user agrees', async () => {
    const { service, agent, ws } = setup('EDIT');
    jest.spyOn(AGENT_TOOLS.get('bind_tags')!, 'run').mockImplementation(() => {
      ws.draft.tagOperations.push({ type: 'DELETE_TAG', tagId, name: 'T1' });
      ws.draft.hasChanges.mockReturnValue(true);
      return Promise.resolve({ bound: 1 });
    });
    const proposed = output(
      await service.call(caller('WRITE'), 'bind_tags', {
        screenId,
        bindings: [],
      }),
    );
    expect(proposed).toMatchObject({
      result: { bound: 1 },
      draft: { tagOperations: 1, hint: expect.stringMatching(/duyệt/) },
    });
    expect(agent.apply).not.toHaveBeenCalled();

    const preview = output(
      await service.call(caller('WRITE'), 'preview_changes', { screenId }),
    );
    expect(preview).toMatchObject({
      changes: true,
      operations: [
        { type: 'UPDATE_WIDGET', widgetId, name: 'P101', widgetType: 'PUMP' },
      ],
      lint: { score: 90 },
    });
    expect(preview).not.toHaveProperty('notice');

    const applied = output(
      await service.call(caller('WRITE'), 'apply_changes', { screenId }),
    );
    expect(applied).toMatchObject({ applied: true, operations: 1 });
    expect(agent.apply).toHaveBeenCalledTimes(1);
  });

  it('lets the web editor review, apply and discard the draft', async () => {
    const { service, agent, events, audit, ws } = setup('EDIT');
    const user = caller('WRITE').user;
    await expect(service.pendingProposal(user.id, screenId)).resolves.toEqual({
      proposal: null,
      draftRevision: null,
    });
    jest.spyOn(AGENT_TOOLS.get('bind_tags')!, 'run').mockImplementation(() => {
      // Tag deletions wait for review.
      if (!ws.draft.tagOperations.length)
        ws.draft.tagOperations.push({ type: 'DELETE_TAG', tagId });
      ws.draft.hasChanges.mockReturnValue(true);
      return Promise.resolve({ bound: 1 });
    });
    const bind = () =>
      service.call(caller('WRITE'), 'bind_tags', { screenId, bindings: [] });
    await bind();
    expect(events.emit).toHaveBeenCalledWith({
      projectId,
      scope: 'agent-drafts',
      screenId,
      userId: 'user-id',
    });
    const pending = await service.pendingProposal(user.id, screenId);
    expect(pending.proposal).toMatchObject({ baseVersion: 3 });
    expect(agent.reviewWorkspace).toHaveBeenCalledWith(ws, 'Đề xuất từ MCP.');
    // Another user sees no draft.
    await expect(
      service.pendingProposal('other-user', screenId),
    ).resolves.toMatchObject({ proposal: null });

    // The client changed the draft after the review: refused.
    await bind();
    await expect(
      service.applyPending(user, screenId, pending.draftRevision!),
    ).rejects.toThrow(/vừa thay đổi/);
    expect(agent.apply).not.toHaveBeenCalled();

    const { draftRevision } = await service.pendingProposal(user.id, screenId);
    await expect(
      service.applyPending(user, screenId, draftRevision!),
    ).resolves.toEqual({ designVersion: 4 });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'mcp.apply',
        detail: expect.objectContaining({ source: 'web' }),
      }),
    );
    await expect(service.pendingProposal(user.id, screenId)).resolves.toEqual({
      proposal: null,
      draftRevision: null,
    });

    await bind();
    events.emit.mockClear();
    await expect(service.discardPending(user.id, screenId)).resolves.toEqual({
      discarded: true,
    });
    expect(events.emit).toHaveBeenCalledWith(
      expect.objectContaining({ scope: 'agent-drafts', userId: 'user-id' }),
    );
    await expect(service.discardPending(user.id, screenId)).resolves.toEqual({
      discarded: false,
    });
  });

  it('rebuilds an unchanged draft when the stored design moved on', async () => {
    const { service, agent, prisma } = setup('EDIT');
    jest.spyOn(AGENT_TOOLS.get('lint_screen')!, 'run').mockResolvedValue({});
    await service.call(caller('READ'), 'lint_screen', { screenId });
    await service.call(caller('READ'), 'lint_screen', { screenId });
    expect(agent.createWorkspace).toHaveBeenCalledTimes(1);
    prisma.screen.findUnique.mockResolvedValue({ projectId, designVersion: 4 });
    await service.call(caller('READ'), 'lint_screen', { screenId });
    expect(agent.createWorkspace).toHaveBeenCalledTimes(2);
  });

  it('hides unexpected errors behind a generic message', async () => {
    const { service } = setup('EDIT');
    jest
      .spyOn(AGENT_TOOLS.get('lint_screen')!, 'run')
      .mockRejectedValue(new Error('connection string leaked'));
    jest
      .spyOn(
        (service as unknown as { logger: { error: () => void } }).logger,
        'error',
      )
      .mockImplementation(() => undefined);
    const result = await service.call(caller('READ'), 'lint_screen', {
      screenId,
    });
    expect(result).toEqual({
      content: [{ type: 'text', text: 'Lỗi máy chủ khi chạy công cụ.' }],
      isError: true,
    });
  });
});
