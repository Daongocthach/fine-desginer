import { randomUUID } from 'node:crypto';
import { DesignerAgentService } from './designer-agent.service';
import type { AgentGatewayService } from './agent-gateway.service';
import type { AgentConversationsService } from './agent-conversations.service';
import type { PrismaService } from '../../database/prisma.service';
import type { ScreensService } from '../screens/screens.service';
import type { TagsService } from '../tags/tags.service';
import type { ChatAgentDto } from './dto/chat-agent.dto';
import type { ModuleRef } from '@nestjs/core';
import { CATALOG, DATASOURCE_ID, tag } from './tools/testing/agent-fixtures';

/** Chat and apply through the tool-using agent and the quick commands. */
describe('Designer agent with tools', () => {
  const screenId = '30000000-0000-4000-8000-000000000001';
  const projectId = '30000000-0000-4000-8000-000000000002';
  const userId = '30000000-0000-4000-8000-000000000003';
  const RUN = '30000000-0000-4000-8000-000000000010';
  const FAULT = '30000000-0000-4000-8000-000000000011';
  const tags = [tag(RUN, 'P301_Run'), tag(FAULT, 'P301_Fault')];
  const storedWidgets: unknown[] = [];

  const prisma = {
    screen: {
      findUnique: jest.fn(async () => ({
        id: screenId,
        projectId,
        name: 'Main',
        description: null,
        type: 'PAGE',
        width: 1280,
        height: 720,
        background: null,
        config: {},
        designVersion: 3,
        widgets: storedWidgets,
      })),
      findMany: jest.fn(async () => []),
    },
    widgetDefinition: {
      findMany: jest.fn(
        async (query?: { where?: { type?: { in?: string[] } } }) =>
          CATALOG.filter(
            (item) =>
              !query?.where?.type?.in ||
              query.where.type.in.includes(item.type),
          ),
      ),
    },
    tag: {
      findMany: jest.fn(async (query?: { where?: { id?: { in: string[] } } }) =>
        tags.filter(
          (item) => !query?.where?.id || query.where.id.in.includes(item.id),
        ),
      ),
      count: jest.fn(
        async (query: { where: { id: { in: string[] } } }) =>
          query.where.id.in.filter((id) => tags.some((item) => item.id === id))
            .length,
      ),
    },
    widgetBinding: { findMany: jest.fn(async () => []) },
    widgetAction: { findMany: jest.fn(async () => []) },
    datasource: { findMany: jest.fn(async () => [{ id: DATASOURCE_ID }]) },
    projectCodeAsset: {
      findMany: jest.fn(async () => []),
      findFirst: jest.fn(),
    },
  };
  const gateway = {
    agentLoopEnabled: () => true,
    complete: jest.fn(),
    status: jest.fn(),
  };
  const conversations = {
    ownerOf: jest.fn(async (screen: string, user: string) => ({
      projectId: `project:${screen}`,
      userId: user,
    })),
    startTurn: jest.fn(async () => undefined),
    history: jest.fn(async () => []),
    finishTurn: jest.fn(async () => ({
      id: randomUUID(),
      planId: null,
      planExpiresAt: null,
    })),
    failTurn: jest.fn(async () => undefined),
    consumePlan: jest.fn(async () => undefined),
    releasePlan: jest.fn(async () => undefined),
    markApplied: jest.fn(async () => undefined),
  };
  const screens = {
    saveDesign: jest.fn(async (_id: string, design: unknown) => ({
      version: 4,
      design,
    })),
  };
  const tagsService = {
    createBulk: jest.fn(
      async (dto: {
        tags: { name: string }[];
      }): Promise<{ id: string; name: string }[]> =>
        dto.tags.map((item) => ({ id: randomUUID(), name: item.name })),
    ),
    update: jest.fn(async () => ({})),
    remove: jest.fn(async () => ({})),
  };
  let service: DesignerAgentService;

  const chat = (prompt: string, extra: Partial<ChatAgentDto> = {}) =>
    service.chat(screenId, userId, {
      conversationId: randomUUID(),
      requestId: randomUUID(),
      mode: 'auto',
      prompt,
      revision: 1,
      draft: { widgets: [] },
      skills: [],
      ...extra,
    });

  beforeEach(() => {
    jest.clearAllMocks();
    service = new DesignerAgentService(
      prisma as unknown as PrismaService,
      gateway as unknown as AgentGatewayService,
      conversations as unknown as AgentConversationsService,
      screens as unknown as ScreensService,
      tagsService as unknown as TagsService,
    );
  });

  it('designs with tools and returns only the changed widgets', async () => {
    gateway.complete
      .mockResolvedValueOnce({
        model: 'local',
        content: JSON.stringify({
          action: 'tools',
          calls: [
            {
              tool: 'add_equipment',
              args: { kind: 'pump', label: 'Bơm P301' },
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        model: 'local',
        content: JSON.stringify({ action: 'final', message: 'Đã thêm bơm.' }),
      });
    const result = await chat('Thêm bơm P301');
    expect(result.kind).toBe('proposal');
    if (result.kind !== 'proposal') throw new Error('proposal expected');
    expect(
      result.operations.filter((item) => item.type === 'ADD_WIDGET'),
    ).toHaveLength(1);
    expect(result).toMatchObject({
      baseVersion: 3,
      model: 'local',
      tagOperations: [],
      steps: [expect.objectContaining({ tool: 'add_equipment', ok: true })],
      lint: expect.objectContaining({ score: expect.any(Number) }),
    });
    const pump = result.normalizedProposal.design.widgets.find(
      (item) => item.type === 'ICON' && item.config?.iconStatusEnabled === true,
    )!;
    // The assistant designs UI only: users bind the pump's tags themselves.
    expect(pump.bindings ?? []).toEqual([]);
    expect(conversations.finishTurn).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      expect.objectContaining({ mode: 'design', content: 'Đã thêm bơm.' }),
    );
  });

  it.each(['PAGE', 'POPUP'] as const)('binds named tags, creates a %s screen and links a button to it on apply', async (screenType) => {
    gateway.complete
      .mockResolvedValueOnce({
        model: 'local',
        content: JSON.stringify({
          action: 'tools',
          calls: [
            {
              tool: 'add_widgets',
              args: {
                widgets: [
                  { type: 'BUTTON', name: 'Button B', x: 24, y: 24 },
                  { type: 'TEXT', name: 'Text A', x: 24, y: 96 },
                ],
              },
            },
            { tool: 'create_screen', args: { name: 'statistics', type: screenType } },
            {
              tool: 'set_navigation',
              args: { links: [{ widgetId: 'Button B', screen: 'statistics' }] },
            },
            {
              tool: 'bind_tags',
              args: {
                bindings: [
                  { widgetId: 'Text A', property: 'text', tag: 'P301_Run' },
                ],
              },
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        model: 'local',
        content: JSON.stringify({ action: 'final', message: 'Xong.' }),
      });
    const result = await chat('Tạo screen statistics, button B mở nó');
    if (result.kind !== 'proposal') throw new Error('proposal expected');
    expect(result.steps?.every((step) => step.ok)).toBe(true);
    const [created] = result.screenOperations ?? [];
    expect(created).toMatchObject({
      type: 'CREATE_SCREEN',
      name: 'statistics',
    });
    const widgets = result.normalizedProposal.design.widgets;
    const button = widgets.find((item) => item.name === 'Button B')!;
    expect(button.actions).toEqual([
      expect.objectContaining({
        event: 'CLICK',
        action: screenType === 'POPUP' ? 'OPEN_POPUP' : 'NAVIGATE_SCREEN',
        target: created.screenId,
      }),
    ]);
    const textA = widgets.find((item) => item.name === 'Text A')!;
    expect(textA.bindings).toEqual([]);
    expect(textA.config?.textTemplate).toMatchObject({ variables: [{ tagId: RUN }] });

    const realId = randomUUID();
    const create = jest.fn(async () => ({ id: realId }));
    const remove = jest.fn(async () => ({}));
    Object.assign(screens, { create, remove });
    const saved = (await service.apply(screenId, userId, {
      baseVersion: 3,
      operations: result.operations,
      screenOperations: result.screenOperations,
    })) as unknown as {
      screenChanges: { created: number };
      design: { widgets: { name: string; actions?: { target: string }[] }[] };
    };
    expect(create).toHaveBeenCalledWith({ projectId, name: 'statistics', ...(screenType === 'POPUP' ? { type: screenType } : {}) });
    expect(saved.screenChanges.created).toBe(1);
    expect(
      saved.design.widgets.find((item) => item.name === 'Button B')!.actions![0]
        .target,
    ).toBe(realId);

    screens.saveDesign.mockRejectedValueOnce(new Error('db down'));
    await expect(
      service.apply(screenId, userId, {
        baseVersion: 3,
        operations: result.operations,
        screenOperations: result.screenOperations,
      }),
    ).rejects.toThrow('db down');
    expect(remove).toHaveBeenCalledWith(realId);
  });

  it('keeps saved bindings the catalog does not list, such as chart series', async () => {
    storedWidgets.push({
      id: '30000000-0000-4000-8000-000000000020',
      name: 'Line Chart',
      type: 'REALTIME_TREND',
      parentWidgetId: null,
      position: { x: 0, y: 0, width: 480, height: 260 },
      visible: true,
      locked: false,
      config: {},
      bindings: [
        {
          id: randomUUID(),
          tagId: RUN,
          property: 'series_2',
          bindingType: 'READ',
          config: {},
        },
      ],
      actions: [],
    });
    try {
      gateway.complete
        .mockResolvedValueOnce({
          model: 'local',
          content: JSON.stringify({
            action: 'tools',
            calls: [
              {
                tool: 'add_widgets',
                args: {
                  widgets: [{ type: 'TEXT', name: 'Tiêu đề', x: 600, y: 24 }],
                },
              },
            ],
          }),
        })
        .mockResolvedValueOnce({
          model: 'local',
          content: JSON.stringify({ action: 'final', message: 'ok' }),
        });
      const result = await chat('Thêm tiêu đề');
      expect(result.kind).toBe('proposal');
      expect(gateway.complete).toHaveBeenCalledTimes(2);
    } finally {
      storedWidgets.pop();
    }
  });

  it('runs slash commands without calling the model', async () => {
    const result = await chat('/thietbi bơm P301');
    expect(gateway.complete).not.toHaveBeenCalled();
    expect(result).toMatchObject({ kind: 'proposal', model: 'lệnh nhanh' });

    const help = await chat('/trogiup');
    expect(help).toMatchObject({
      kind: 'message',
      message: expect.stringContaining('/gantag'),
    });

    const bad = await chat('/doiten thiếu mũi tên');
    expect(bad).toMatchObject({
      kind: 'message',
      message: expect.stringContaining('Cú pháp'),
    });
  });

  it('creates tags, binds widgets to them and rolls back when saving fails', async () => {
    const placeholder = randomUUID();
    const operations = [
      {
        type: 'ADD_WIDGET' as const,
        widget: {
          id: randomUUID(),
          name: 'Level',
          type: 'TANK',
          bindings: [
            {
              tagId: placeholder,
              property: 'value',
              bindingType: 'READ' as const,
            },
          ],
        },
      },
    ];
    tagsService.createBulk.mockImplementationOnce(async () => {
      const created = { id: randomUUID(), name: 'TK1_Level' };
      tags.push({
        ...tag(created.id, created.name),
        datasourceId: DATASOURCE_ID,
      });
      return [created];
    });
    const saved = (await service.apply(screenId, userId, {
      baseVersion: 3,
      operations,
      tagOperations: [
        {
          type: 'CREATE_TAG',
          tagId: placeholder,
          tag: {
            datasourceId: DATASOURCE_ID,
            name: 'TK1_Level',
            address: 'ns=2;s=TK1',
            dataType: 'Double',
          },
        },
      ],
    })) as unknown as {
      tagChanges: { created: number };
      design: { widgets: { bindings: { tagId: string }[] }[] };
    };
    expect(saved.tagChanges.created).toBe(1);
    const boundId = saved.design.widgets[0].bindings[0].tagId;
    expect(boundId).not.toBe(placeholder);
    expect(tags.some((item) => item.id === boundId)).toBe(true);

    screens.saveDesign.mockRejectedValueOnce(new Error('db down'));
    tagsService.createBulk.mockResolvedValueOnce([
      { id: 'created-2', name: 'X' },
    ]);
    await expect(
      service.apply(screenId, userId, {
        baseVersion: 3,
        operations: [],
        tagOperations: [
          {
            type: 'CREATE_TAG',
            tagId: randomUUID(),
            tag: {
              datasourceId: DATASOURCE_ID,
              name: 'X',
              address: 'x',
              dataType: 'Boolean',
            },
          },
        ],
      }),
    ).rejects.toThrow('db down');
    expect(tagsService.remove).toHaveBeenCalledWith('created-2');
  });

  it('merges glossary terms before saving and reverts them when saving fails', async () => {
    const undo = { created: ['lich_su'], previous: [] };
    const localization = {
      mergeGlossary: jest.fn(async () => undo),
      revertGlossaryMerge: jest.fn(async () => undefined),
    };
    const withLocalization = new DesignerAgentService(
      prisma as unknown as PrismaService,
      gateway as unknown as AgentGatewayService,
      conversations as unknown as AgentConversationsService,
      screens as unknown as ScreensService,
      tagsService as unknown as TagsService,
      { get: () => localization } as unknown as ModuleRef,
    );
    const glossaryOperations = [
      { key: 'lich_su', texts: { vi: 'Lịch sử', en: 'History' }, isNew: true },
    ];
    const saved = (await withLocalization.apply(screenId, userId, {
      baseVersion: 3,
      operations: [],
      glossaryOperations,
    })) as unknown as { glossaryChanges: { created: number } };
    expect(localization.mergeGlossary).toHaveBeenCalledWith(
      projectId,
      glossaryOperations,
    );
    expect(saved.glossaryChanges.created).toBe(1);

    screens.saveDesign.mockRejectedValueOnce(new Error('db down'));
    await expect(
      withLocalization.apply(screenId, userId, {
        baseVersion: 3,
        operations: [],
        glossaryOperations,
      }),
    ).rejects.toThrow('db down');
    expect(localization.revertGlossaryMerge).toHaveBeenCalledWith(
      projectId,
      undo,
    );
  });

  it('applies a proposal whose removed widget was deleted meanwhile', async () => {
    const added = randomUUID();
    const saved = (await service.apply(screenId, userId, {
      baseVersion: 2,
      operations: [
        { type: 'REMOVE_WIDGET', widgetId: randomUUID() },
        {
          type: 'ADD_WIDGET',
          widget: { id: added, name: 'Header', type: 'PANEL' },
        },
      ],
    })) as unknown as { design: { widgets: { id: string }[] } };
    expect(saved.design.widgets.map((item) => item.id)).toEqual([added]);
  });

  it('deletes only tags that nothing uses after saving', async () => {
    prisma.widgetBinding.findMany.mockResolvedValueOnce([
      { tagId: RUN },
    ] as never);
    const result = (await service.apply(screenId, userId, {
      baseVersion: 3,
      operations: [],
      tagOperations: [
        { type: 'DELETE_TAG', tagId: RUN },
        { type: 'DELETE_TAG', tagId: FAULT },
      ],
    })) as unknown as { tagChanges: { deleted: number; skipped: string[] } };
    expect(result.tagChanges).toMatchObject({
      deleted: 1,
      skipped: ['P301_Run'],
    });
    expect(tagsService.remove).toHaveBeenCalledWith(FAULT);
    expect(tagsService.remove).not.toHaveBeenCalledWith(RUN);
  });

  it('reports the steps of a running request', async () => {
    let release: () => void = () => undefined;
    gateway.complete.mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => (release = resolve));
      return {
        model: 'm',
        content: JSON.stringify({ action: 'answer', message: 'ok' }),
      };
    });
    const requestId = randomUUID();
    const pending = chat('Câu hỏi', { requestId });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(await service.progress(screenId, userId, requestId)).toEqual({
      running: true,
      steps: [],
    });
    expect(
      (await service.progress(screenId, 'someone-else', requestId)).running,
    ).toBe(false);
    release();
    await pending;
    expect((await service.progress(screenId, userId, requestId)).running).toBe(false);
  });
});
