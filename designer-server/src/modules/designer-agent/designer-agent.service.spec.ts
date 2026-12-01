import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { DesignerAgentService } from './designer-agent.service';
import { AgentGatewayService } from './agent-gateway.service';
import {
  AgentConversationsService,
  AssistantReply,
  ConversationOwner,
  PLAN_APPROVAL_TTL_MS,
} from './agent-conversations.service';
import { PrismaService } from '../../database/prisma.service';
import { ChatAgentDto } from './dto/chat-agent.dto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { randomUUID } from 'node:crypto';

/** In-memory stand-in for the persisted conversations with the same plan rules. */
function createConversations() {
  const owners = new Map<string, ConversationOwner>();
  const turns = new Map<string, { status: string; error?: string }>();
  const replies: AssistantReply[] = [];
  const plans = new Map<
    string,
    { conversationId: string; expiresAt: number; usedAt?: number }
  >();
  const fake = {
    turns,
    replies,
    plans,
    assertOwned: jest.fn().mockResolvedValue({ id: 'owned' }),
    // Each test screen stands for its own project.
    ownerOf: jest.fn(async (screenId: string, userId: string) => ({
      projectId: `project:${screenId}`,
      userId,
    })),
    history: jest.fn().mockResolvedValue([]),
    startTurn: jest.fn(
      async (
        owner: ConversationOwner,
        input: { conversationId: string; requestId: string },
      ) => {
        const current = owners.get(input.conversationId);
        if (
          current &&
          (current.projectId !== owner.projectId ||
            current.userId !== owner.userId)
        )
          throw new Error('not owned');
        owners.set(input.conversationId, owner);
        turns.set(input.requestId, { status: 'RUNNING' });
      },
    ),
    finishTurn: jest.fn(
      async (
        conversationId: string,
        requestId: string,
        reply: AssistantReply,
      ) => {
        turns.set(requestId, { status: 'DONE' });
        replies.push(reply);
        const planId = reply.readyToDesign ? randomUUID() : null;
        const planExpiresAt = planId
          ? new Date(Date.now() + PLAN_APPROVAL_TTL_MS)
          : null;
        if (planId)
          plans.set(planId, {
            conversationId,
            expiresAt: planExpiresAt!.getTime(),
          });
        return { id: randomUUID(), planId, planExpiresAt };
      },
    ),
    failTurn: jest.fn(
      async (requestId: string, status: string, error?: string) => {
        turns.set(requestId, { status, error });
      },
    ),
    consumePlan: jest.fn(
      async (
        owner: ConversationOwner,
        conversationId: string,
        planId?: string,
      ) => {
        if (!planId) throw new BadRequestException('plan required');
        const plan = plans.get(planId);
        const planOwner = plan && owners.get(plan.conversationId);
        if (
          !plan ||
          plan.conversationId !== conversationId ||
          planOwner?.projectId !== owner.projectId ||
          planOwner?.userId !== owner.userId ||
          plan.usedAt !== undefined ||
          plan.expiresAt <= Date.now()
        )
          throw new ConflictException('invalid plan');
        plan.usedAt = Date.now();
      },
    ),
    releasePlan: jest.fn(async (planId: string) => {
      const plan = plans.get(planId);
      if (plan) delete plan.usedAt;
    }),
    markApplied: jest.fn(),
    messages: jest.fn(),
  };
  return fake;
}

describe('Designer agent', () => {
  const id = '10000000-0000-4000-8000-000000000001';
  const userId = '60000000-0000-4000-8000-000000000006';
  const conversationId = '70000000-0000-4000-8000-000000000007';
  const widget = { id, name: 'Title', type: 'TEXT', config: { text: 'Hello' } };
  const definition = {
    type: 'TEXT',
    defaultWidth: 180,
    defaultHeight: 40,
    defaultConfig: { fontSize: 16 },
  };
  const prisma = {
    screen: { findUnique: jest.fn() },
    widgetDefinition: { findMany: jest.fn() },
    tag: { findMany: jest.fn(), count: jest.fn() },
    projectCodeAsset: { findMany: jest.fn(), findFirst: jest.fn() },
  };
  const gateway = { complete: jest.fn(), status: jest.fn() };
  let conversations: ReturnType<typeof createConversations>;
  let service: DesignerAgentService;
  let input: ChatAgentDto;
  const baseInput = (): ChatAgentDto => ({
    conversationId,
    requestId: randomUUID(),
    mode: 'design',
    prompt: 'Add a title',
    revision: 4,
    draft: { widgets: [] },
    skills: [
      {
        id: 'enabled',
        name: 'Use blue',
        description: '',
        instructions: 'Blue titles',
        enabled: true,
      },
      {
        id: 'disabled',
        name: 'Disabled',
        description: '',
        instructions: 'SECRET_DISABLED_SKILL',
        enabled: false,
      },
    ],
  });
  const design = (overrides: Partial<ChatAgentDto> = {}) =>
    service.chat(id, userId, {
      ...input,
      requestId: randomUUID(),
      ...overrides,
    });
  const issueApproval = async (
    screenId = id,
    conversation = conversationId,
  ) => {
    gateway.complete.mockResolvedValueOnce({
      model: 'test',
      content: JSON.stringify({
        message: 'Kế hoạch đã sẵn sàng.',
        readyToDesign: true,
      }),
    });
    const result = await service.chat(screenId, userId, {
      ...input,
      conversationId: conversation,
      requestId: randomUUID(),
      mode: 'discuss',
      prompt: 'Lập kế hoạch cho màn hình',
      approvedPlanId: undefined,
    });
    if (
      result.kind !== 'message' ||
      !result.readyToDesign ||
      !('planId' in result) ||
      !result.planId
    )
      throw new Error('Expected approved discussion plan');
    return result.planId;
  };
  beforeEach(async () => {
    jest.resetAllMocks();
    prisma.screen.findUnique.mockResolvedValue({
      id,
      projectId: id,
      width: 800,
      height: 600,
      config: {},
      widgets: [],
    });
    prisma.widgetDefinition.findMany.mockResolvedValue([definition]);
    prisma.tag.findMany.mockResolvedValue([]);
    prisma.tag.count.mockResolvedValue(0);
    prisma.projectCodeAsset.findMany.mockResolvedValue([]);
    gateway.complete.mockResolvedValue({
      model: 'test',
      content: JSON.stringify({
        assistantMessage: 'Title added',
        design: { widgets: [widget] },
      }),
    });
    conversations = createConversations();
    service = new DesignerAgentService(
      prisma as unknown as PrismaService,
      gateway as unknown as AgentGatewayService,
      conversations as unknown as AgentConversationsService,
    );
    input = baseInput();
    input.approvedPlanId = await issueApproval();
    gateway.complete.mockClear();
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });
  it('returns a normalized proposal and stores it as the assistant reply', async () => {
    const result = await service.chat(id, userId, input);
    expect(result.kind).toBe('proposal');
    if (result.kind !== 'proposal') throw new Error('Expected proposal');
    expect(result.revision).toBe(4);
    expect(result).toMatchObject({
      messageId: expect.any(String),
      proposalState: 'PENDING',
    });
    expect(result.normalizedProposal.design.widgets[0].position).toMatchObject({
      width: 180,
      height: 40,
    });
    const messages = JSON.stringify(gateway.complete.mock.calls[0][1]);
    expect(messages).toContain('user has already approved the plan');
    expect(messages).toContain('Blue titles');
    expect(messages).not.toContain('SECRET_DISABLED_SKILL');
    expect(result.appliedSkills).toEqual(['Use blue']);
    expect(conversations.turns.get(input.requestId)).toEqual({
      status: 'DONE',
    });
    expect(conversations.replies.at(-1)).toMatchObject({
      mode: 'design',
      content: 'Title added',
      proposal: expect.objectContaining({ kind: 'proposal' }),
    });
  });
  it('sends no project tags: users bind tags themselves', async () => {
    prisma.tag.findMany.mockResolvedValue(
      Array.from({ length: 400 }, (_, index) => ({
        id: randomUUID(),
        name: index === 250 ? 'Pump_Pressure' : `Tag${index}`,
        address: `ns=1;s=Tag${index}`,
        dataType: 'Double',
        access: 'READ',
        unit: null,
        config: { secretNodeDetails: 'x'.repeat(200) },
      })),
    );
    await service.chat(id, userId, { ...input, prompt: 'Show pump pressure' });
    const [, messages] = gateway.complete.mock.calls[0] as [
      unknown,
      { role: string; content: string }[],
    ];
    const context = JSON.parse(messages.at(-1)!.content) as {
      tags?: unknown;
    };
    expect(context.tags).toBeUndefined();
    expect(messages.at(-1)!.content).not.toContain('Pump_Pressure');
    expect(messages[0].content).toContain('Users bind tags themselves');
  });
  it('sends the stored conversation history to the model', async () => {
    conversations.history.mockResolvedValueOnce([
      { role: 'user', content: 'Earlier request' },
      { role: 'assistant', content: 'Earlier answer' },
    ]);
    await service.chat(id, userId, input);
    expect(conversations.history).toHaveBeenCalledWith(
      conversationId,
      input.requestId,
      id,
    );
    const messages = gateway.complete.mock.calls[0][1] as {
      role: string;
      content: unknown;
    }[];
    expect(messages.slice(1, 3)).toEqual([
      { role: 'user', content: 'Earlier request' },
      { role: 'assistant', content: 'Earlier answer' },
    ]);
  });
  it('marks a failed request, keeps its plan and releases the lock', async () => {
    // Both the first reply and the corrective retry are invalid.
    gateway.complete
      .mockResolvedValueOnce({ model: 'test', content: 'invalid' })
      .mockResolvedValueOnce({ model: 'test', content: 'invalid' });
    const failing = { ...input, requestId: randomUUID() };
    await expect(service.chat(id, userId, failing)).rejects.toThrow(
      BadGatewayException,
    );
    expect(conversations.turns.get(failing.requestId)).toMatchObject({
      status: 'FAILED',
      error: expect.stringContaining('JSON'),
    });
    // The same plan can be started again after a failure.
    await expect(design()).resolves.toMatchObject({ valid: true });
  });
  it.each([
    {},
    { assistantMessage: 'x', design: null },
    { assistantMessage: 'x', design: { widgets: 'bad' } },
  ])('rejects malformed AI schema %j', async (raw) => {
    const reply = { model: 'test', content: JSON.stringify(raw) };
    gateway.complete.mockResolvedValueOnce(reply).mockResolvedValueOnce(reply);
    await expect(design()).rejects.toThrow(BadGatewayException);
    expect(gateway.complete).toHaveBeenCalledTimes(2);
  });
  it('retries once with the rejection reason and returns the corrected proposal', async () => {
    gateway.complete.mockResolvedValueOnce({
      model: 'test',
      content: JSON.stringify({
        assistantMessage: 'x',
        operations: [
          { type: 'ADD_WIDGET', widget: { name: 'A', type: 'INVENTED' } },
        ],
      }),
    });
    const result = await design();
    expect(result).toMatchObject({ kind: 'proposal', valid: true });
    expect(gateway.complete).toHaveBeenCalledTimes(2);
    const retry = gateway.complete.mock.calls[1][1] as {
      role: string;
      content: string;
    }[];
    expect(retry.at(-1)).toMatchObject({ role: 'user' });
    expect(retry.at(-1)!.content).toContain(
      'Unsupported widget types: INVENTED',
    );
  });
  it('designs an auto request in one call without a plan', async () => {
    const result = await design({ mode: 'auto', approvedPlanId: undefined });
    expect(result).toMatchObject({ kind: 'proposal', valid: true });
    expect(gateway.complete).toHaveBeenCalledTimes(1);
    expect(conversations.consumePlan).not.toHaveBeenCalled();
    const system = (
      gateway.complete.mock.calls[0][1] as { content: string }[]
    )[0].content;
    expect(system).toContain('do not ask for confirmation');
    expect(conversations.replies.at(-1)).toMatchObject({ mode: 'design' });
  });
  it('answers a question in auto mode as a plain message', async () => {
    gateway.complete.mockResolvedValueOnce({
      model: 'test',
      content: JSON.stringify({
        assistantMessage: 'Dùng tab Bindings.',
        operations: [],
      }),
    });
    const result = await design({ mode: 'auto', approvedPlanId: undefined });
    expect(result).toMatchObject({
      kind: 'message',
      message: 'Dùng tab Bindings.',
      readyToDesign: false,
    });
    expect(conversations.replies.at(-1)).toMatchObject({ mode: 'discuss' });
  });
  it('still requires a plan for design mode and rejects empty operations there', async () => {
    await expect(design({ approvedPlanId: undefined })).rejects.toThrow(
      BadRequestException,
    );
    const empty = {
      model: 'test',
      content: JSON.stringify({ assistantMessage: 'x', operations: [] }),
    };
    gateway.complete.mockResolvedValueOnce(empty).mockResolvedValueOnce(empty);
    await expect(design()).rejects.toThrow(BadGatewayException);
  });
  it('merges partial UPDATE_WIDGET patches into the current widget', async () => {
    prisma.screen.findUnique.mockResolvedValue({
      id,
      projectId: id,
      width: 800,
      height: 600,
      config: {},
      designVersion: 3,
      widgets: [
        {
          ...widget,
          parentWidgetId: null,
          x: 10,
          y: 20,
          width: 180,
          height: 40,
          rotation: 0,
          zIndex: 1,
          visible: true,
          locked: false,
          config: { text: 'Hello', fontSize: 16 },
          bindings: [],
          actions: [],
        },
      ],
    });
    gateway.complete.mockResolvedValueOnce({
      model: 'test',
      content: JSON.stringify({
        assistantMessage: 'Moved',
        operations: [
          {
            type: 'UPDATE_WIDGET',
            widgetId: id,
            widget: { position: { x: 50 }, config: { color: '#00f' } },
          },
        ],
      }),
    });
    const result = await design({ mode: 'auto', approvedPlanId: undefined });
    if (result.kind !== 'proposal') throw new Error('Expected proposal');
    expect(gateway.complete).toHaveBeenCalledTimes(1);
    expect(result.normalizedProposal.design.widgets[0]).toMatchObject({
      name: 'Title',
      type: 'TEXT',
      position: { x: 50, y: 20, width: 180 },
      config: { text: 'Hello', fontSize: 16, color: '#00f' },
    });
  });
  it('rejects invented widget types and tag IDs', async () => {
    await expect(
      service.validate(id, {
        assistantMessage: 'x',
        design: { widgets: [{ ...widget, type: 'INVENTED' }] },
      }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.validate(id, {
        assistantMessage: 'x',
        design: {
          widgets: [
            { ...widget, bindings: [{ property: 'value', tagId: id }] },
          ],
        },
      }),
    ).rejects.toThrow(BadRequestException);
  });
  it('accepts per-series chart bindings saved by the designer', async () => {
    const tagId = randomUUID();
    prisma.widgetDefinition.findMany.mockResolvedValue([
      definition,
      {
        type: 'REALTIME_TREND',
        defaultWidth: 400,
        defaultHeight: 240,
        defaultConfig: {},
        propertySchema: { bindable: ['series', 'visible'] },
      },
    ]);
    prisma.tag.findMany.mockResolvedValue([{ id: tagId }]);
    prisma.tag.count.mockResolvedValue(1);
    const trend = (property: string) => ({
      id,
      name: 'Line Chart',
      type: 'REALTIME_TREND',
      config: {},
      bindings: [{ property, tagId }],
    });
    for (const property of ['series_1', 'series_mv95plsm_2', 'value', 'value2'])
      await expect(
        service.validate(id, {
          assistantMessage: 'x',
          design: { widgets: [trend(property)] },
        }),
      ).resolves.toBeDefined();
    await expect(
      service.validate(id, {
        assistantMessage: 'x',
        design: { widgets: [trend('color')] },
      }),
    ).rejects.toThrow('contains a binding not supported by REALTIME_TREND');
  });
  it('rejects duplicate IDs and cyclic parents', async () => {
    await expect(
      service.validate(id, {
        assistantMessage: 'x',
        design: { widgets: [widget, widget] },
      }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.validate(id, {
        assistantMessage: 'x',
        design: { widgets: [{ ...widget, parentWidgetId: id }] },
      }),
    ).rejects.toThrow(BadRequestException);
  });
  it('protects screen settings from model output', async () => {
    gateway.complete.mockResolvedValueOnce({
      model: 'test',
      content: JSON.stringify({
        assistantMessage: 'x',
        design: {
          screen: {
            config: { agentSkills: [] },
            width: 100,
            background: '#fff',
          },
          widgets: [],
        },
      }),
    });
    const result = await design();
    expect(result.kind).toBe('proposal');
    if (result.kind !== 'proposal') throw new Error('Expected proposal');
    expect(result.normalizedProposal.design.screen).toEqual({
      name: undefined,
      description: undefined,
      background: '#fff',
    });
  });
  it('acknowledges persisted jobs immediately and completes its queue without any connected client', async () => {
    let completeFirst!: (value: { model: string; content: string }) => void;
    gateway.complete.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          completeFirst = resolve;
        }),
    );
    gateway.complete.mockResolvedValueOnce({
      model: 'test',
      content: JSON.stringify({
        message: 'second reply',
        readyToDesign: false,
      }),
    });
    const first = {
      ...input,
      mode: 'discuss' as const,
      requestId: randomUUID(),
      prompt: 'first question',
    };
    const second = {
      ...first,
      requestId: randomUUID(),
      prompt: 'second question',
    };
    await expect(service.submit(id, userId, first)).resolves.toEqual({
      requestId: first.requestId,
    });
    await new Promise((done) => setImmediate(done));
    await service.submit(id, userId, second);
    expect(conversations.turns.get(second.requestId)?.status).toBe('RUNNING');
    expect((await service.job(id, userId, first.requestId)).status).toBe(
      'RUNNING',
    );
    expect((await service.job(id, userId, second.requestId)).status).toBe(
      'QUEUED',
    );
    const calls = gateway.complete.mock.calls.length;
    // A retry after the acknowledgement was lost must not execute twice.
    await service.submit(id, userId, first);
    expect(gateway.complete).toHaveBeenCalledTimes(calls);
    await expect(
      service.job(id, randomUUID(), first.requestId),
    ).rejects.toThrow('Request not found');
    completeFirst({
      model: 'test',
      content: JSON.stringify({ message: 'first reply', readyToDesign: false }),
    });
    await new Promise((done) => setImmediate(done));
    expect(await service.job(id, userId, first.requestId)).toMatchObject({
      status: 'DONE',
      result: { kind: 'message' },
    });
    expect(await service.job(id, userId, second.requestId)).toMatchObject({
      status: 'DONE',
      result: { kind: 'message' },
    });
    expect(
      conversations.replies.slice(-2).map((reply) => reply.content),
    ).toEqual(['first reply', 'second reply']);
  });

  it('cancels queued work without cancelling another user or leaving a forever-running message', async () => {
    let completeFirst!: (value: { model: string; content: string }) => void;
    gateway.complete.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          completeFirst = resolve;
        }),
    );
    const first = {
      ...input,
      mode: 'discuss' as const,
      requestId: randomUUID(),
      prompt: 'first question',
    };
    const second = { ...first, requestId: randomUUID() };
    await service.submit(id, userId, first);
    await new Promise((done) => setImmediate(done));
    await service.submit(id, userId, second);
    expect(await service.cancel(id, randomUUID(), second.requestId)).toEqual({
      cancelled: false,
    });
    expect(await service.cancel(id, userId, second.requestId)).toEqual({
      cancelled: true,
    });
    expect(conversations.turns.get(second.requestId)?.status).toBe('CANCELLED');
    const calls = gateway.complete.mock.calls.length;
    completeFirst({
      model: 'test',
      content: JSON.stringify({ message: 'done', readyToDesign: false }),
    });
    await new Promise((done) => setImmediate(done));
    expect(gateway.complete).toHaveBeenCalledTimes(calls);
    expect((await service.job(id, userId, second.requestId)).status).toBe(
      'CANCELLED',
    );
  });

  it('rejects jobs outside the owned conversation before persisting or starting work', async () => {
    conversations.assertOwned.mockRejectedValueOnce(new Error('not owned'));
    const calls = conversations.startTurn.mock.calls.length;
    await expect(service.submit(id, randomUUID(), input)).rejects.toThrow(
      'not owned',
    );
    expect(conversations.startTurn).toHaveBeenCalledTimes(calls);
    await expect(service.job(id, userId, input.requestId)).rejects.toThrow(
      'Request not found',
    );
  });

  it('runs interrupt requests before other waiting jobs', async () => {
    let completeFirst!: (value: { model: string; content: string }) => void;
    gateway.complete.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          completeFirst = resolve;
        }),
    );
    const first = {
      ...input,
      mode: 'discuss' as const,
      requestId: randomUUID(),
      prompt: 'first question',
    };
    await service.submit(id, userId, first);
    await new Promise((done) => setImmediate(done));
    await service.submit(id, userId, {
      ...first,
      requestId: randomUUID(),
      prompt: 'ordinary question',
    });
    await service.submit(id, userId, {
      ...first,
      requestId: randomUUID(),
      prompt: 'priority question',
      priority: true,
    });
    gateway.complete.mockResolvedValueOnce({
      model: 'test',
      content: JSON.stringify({
        message: 'priority reply',
        readyToDesign: false,
      }),
    });
    gateway.complete.mockResolvedValueOnce({
      model: 'test',
      content: JSON.stringify({
        message: 'ordinary reply',
        readyToDesign: false,
      }),
    });
    completeFirst({
      model: 'test',
      content: JSON.stringify({ message: 'first reply', readyToDesign: false }),
    });
    await new Promise((done) => setImmediate(done));
    expect(
      conversations.replies.slice(-3).map((reply) => reply.content),
    ).toEqual(['first reply', 'priority reply', 'ordinary reply']);
  });

  it('prevents overlapping requests in one conversation', async () => {
    let resolve: (value: { model: string; content: string }) => void;
    gateway.complete.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const pending = design();
    await new Promise((done) => setImmediate(done));
    await expect(
      design({ mode: 'discuss', prompt: 'Thêm nút' }),
    ).rejects.toThrow(ConflictException);
    resolve!({
      model: 'test',
      content: JSON.stringify({
        assistantMessage: 'x',
        design: { widgets: [] },
      }),
    });
    await pending;
  });
  it('runs conversations of the same screen in parallel', async () => {
    const otherConversation = '80000000-0000-4000-8000-000000000008';
    const otherPlan = await issueApproval(id, otherConversation);
    const resolvers: ((value: { model: string; content: string }) => void)[] =
      [];
    gateway.complete.mockImplementation(
      () =>
        new Promise((done) => {
          resolvers.push(done);
        }),
    );
    const first = design();
    const second = design({
      conversationId: otherConversation,
      approvedPlanId: otherPlan,
    });
    await new Promise((done) => setImmediate(done));
    expect(resolvers).toHaveLength(2);
    expect(service.runningConversations(`project:${id}`, userId)).toHaveLength(
      2,
    );
    const reply = {
      model: 'test',
      content: JSON.stringify({
        assistantMessage: 'x',
        design: { widgets: [] },
      }),
    };
    resolvers.forEach((done) => done(reply));
    await expect(first).resolves.toMatchObject({ kind: 'proposal' });
    await expect(second).resolves.toMatchObject({ kind: 'proposal' });
    expect(service.runningConversations(`project:${id}`, userId)).toEqual([]);
  });
  it('rejects design without a valid approval for the same conversation', async () => {
    await expect(design({ approvedPlanId: undefined })).rejects.toThrow(
      BadRequestException,
    );
    await expect(design({ approvedPlanId: randomUUID() })).rejects.toThrow(
      ConflictException,
    );
    await expect(
      service.chat('30000000-0000-4000-8000-000000000003', userId, {
        ...input,
        conversationId: '90000000-0000-4000-8000-000000000009',
        requestId: randomUUID(),
      }),
    ).rejects.toThrow(ConflictException);
  });
  it('supports multiple approved plans and consumes each plan once', async () => {
    const firstPlanId = input.approvedPlanId!;
    const secondPlanId = await issueApproval();
    await expect(
      design({ approvedPlanId: firstPlanId }),
    ).resolves.toMatchObject({ kind: 'proposal' });
    await expect(design({ approvedPlanId: firstPlanId })).rejects.toThrow(
      ConflictException,
    );
    await expect(
      design({ approvedPlanId: secondPlanId }),
    ).resolves.toMatchObject({ kind: 'proposal' });
  });
  it('expires approved plans after 30 minutes', async () => {
    const issuedAt = new Date('2030-01-01T00:00:00.000Z').getTime();
    const now = jest.spyOn(Date, 'now').mockReturnValue(issuedAt);
    const validPlanId = await issueApproval();

    now.mockReturnValue(issuedAt + PLAN_APPROVAL_TTL_MS - 1);
    await expect(
      design({ approvedPlanId: validPlanId }),
    ).resolves.toMatchObject({ kind: 'proposal' });

    const expiredPlanId = await issueApproval();
    now.mockReturnValue(issuedAt + 2 * PLAN_APPROVAL_TTL_MS - 1);
    await expect(design({ approvedPlanId: expiredPlanId })).rejects.toThrow(
      ConflictException,
    );
  });
  it('sends draft as text context and reports no images when discuss has none', async () => {
    gateway.complete.mockResolvedValueOnce({
      model: 'test',
      content: JSON.stringify({ message: 'Cần làm rõ.', readyToDesign: false }),
    });
    const result = await design({
      mode: 'discuss',
      prompt: 'Phân tích canvas',
      draft: { screen: { name: 'Draft text context' }, widgets: [] },
      images: undefined,
    });
    expect(result).not.toHaveProperty('planId');
    const [, messages, hasImages] = gateway.complete.mock.calls[0];
    expect(hasImages).toBe(false);
    expect(messages.at(-1).content).toEqual(expect.any(String));
    expect(messages.at(-1).content).toContain('Draft text context');
  });
  it('discusses a plan without returning a proposal', async () => {
    gateway.complete.mockResolvedValueOnce({
      model: 'test',
      content: JSON.stringify({
        message: 'Bố cục gồm tiêu đề và khu vực trạng thái.',
        readyToDesign: true,
      }),
    });
    const image = 'data:image/png;base64,AA==';
    const result = await design({
      mode: 'discuss',
      prompt: 'Hãy tạo giao diện giám sát',
      draft: {
        screen: { name: 'Canvas hiện tại', background: '#123456' },
        widgets: [],
      },
      images: [image],
      imageNames: ['mau.png'],
    });
    expect(result).toMatchObject({
      kind: 'message',
      readyToDesign: true,
      model: 'test',
      messageId: expect.any(String),
      planExpiresAt: expect.any(Date),
    });
    expect(result).toHaveProperty('planId', expect.any(String));
    expect(result).not.toHaveProperty('normalizedProposal');
    expect(conversations.startTurn).toHaveBeenLastCalledWith(
      { projectId: `project:${id}`, userId },
      expect.objectContaining({ imageNames: ['mau.png'], mode: 'discuss' }),
    );
    expect(conversations.replies.at(-1)).toMatchObject({
      readyToDesign: true,
      designPrompt: 'Hãy tạo giao diện giám sát',
    });
    const [model, messages, hasImages, options] =
      gateway.complete.mock.calls[0];
    expect(model).toBeUndefined();
    expect(hasImages).toBe(true);
    expect(JSON.stringify(messages)).toContain('outline a basic layout');
    const userMessage = messages.at(-1) as {
      content: { type: string; text?: string; image_url?: { url: string } }[];
    };
    expect(userMessage.content[0]).toMatchObject({
      type: 'text',
      text: expect.stringContaining('Canvas hiện tại'),
    });
    expect(userMessage.content[0].text).toContain('Hãy tạo giao diện giám sát');
    expect(userMessage.content[1]).toEqual({
      type: 'image_url',
      image_url: { url: image },
    });
    expect(options).toMatchObject({ maxTokens: 700 });
    expect(options.signal).toBeInstanceOf(AbortSignal);
  });
  it('returns greetings as stored non-ready messages without calling AI', async () => {
    await expect(
      design({ mode: 'discuss', prompt: 'Xin chào' }),
    ).resolves.toMatchObject({
      kind: 'message',
      readyToDesign: false,
    });
    expect(gateway.complete).not.toHaveBeenCalled();
    expect(conversations.finishTurn).toHaveBeenCalled();
  });
  it('cancels only the matching request of the same user and marks it cancelled', async () => {
    let rejectFirst!: (error: Error) => void;
    gateway.complete.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectFirst = reject;
        }),
    );
    const first = service.chat(id, userId, input);
    await new Promise((done) => setImmediate(done));
    expect(
      await service.cancel(id, userId, '30000000-0000-4000-8000-000000000003'),
    ).toEqual({ cancelled: false });
    expect(await service.cancel(id, randomUUID(), input.requestId)).toEqual({
      cancelled: false,
    });
    expect(await service.cancel(id, userId, input.requestId)).toEqual({
      cancelled: true,
    });
    expect(gateway.complete.mock.calls[0][3].signal.aborted).toBe(true);

    // The conversation accepts a new request while the cancelled one settles.
    const secondPlan = await issueApproval();
    rejectFirst(new Error('cancelled'));
    await expect(first).rejects.toThrow('cancelled');
    expect(conversations.turns.get(input.requestId)?.status).toBe('CANCELLED');
    await expect(design({ approvedPlanId: secondPlan })).resolves.toMatchObject(
      { kind: 'proposal' },
    );
  });
  it('does not return a proposal when cancelled during validation', async () => {
    let continueValidation!: () => void;
    const originalValidate = service.validate.bind(service);
    jest.spyOn(service, 'validate').mockImplementationOnce(async (...args) => {
      await new Promise<void>((resolve) => {
        continueValidation = resolve;
      });
      return originalValidate(...args);
    });
    const pending = service.chat(id, userId, input);
    await new Promise((done) => setImmediate(done));
    expect(await service.cancel(id, userId, input.requestId)).toEqual({
      cancelled: true,
    });
    continueValidation();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(conversations.finishTurn).toHaveBeenCalledTimes(1);
  });
  it('reports running messages this server no longer runs as interrupted', async () => {
    conversations.messages.mockResolvedValueOnce([
      { id: 'a', status: 'RUNNING' },
      { id: 'b', status: 'DONE' },
    ]);
    await expect(service.messages(id, userId, conversationId)).resolves.toEqual(
      [
        expect.objectContaining({ id: 'a', status: 'FAILED' }),
        { id: 'b', status: 'DONE' },
      ],
    );
  });
  it('requires request lifecycle fields and limits image URLs at the request boundary', async () => {
    const errors = await validate(
      plainToInstance(ChatAgentDto, {
        ...input,
        conversationId: 'not-a-uuid',
        requestId: 'not-a-uuid',
        mode: 'invalid',
        approvedPlanId: 'not-a-uuid',
        draft: undefined,
        images: ['https://private-host/image'],
      }),
    );
    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining([
        'conversationId',
        'requestId',
        'mode',
        'approvedPlanId',
        'draft',
        'images',
      ]),
    );
  });
});
