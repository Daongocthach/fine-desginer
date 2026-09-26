import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { DesignerAgentService } from './designer-agent.service';
import { AgentGatewayService } from './agent-gateway.service';
import { PrismaService } from '../../database/prisma.service';
import { ChatAgentDto } from './dto/chat-agent.dto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { randomUUID } from 'node:crypto';

describe('Designer agent', () => {
  const id = '10000000-0000-4000-8000-000000000001';
  const widget = { id, name: 'Title', type: 'TEXT', config: { text: 'Hello' } };
  const definition = {
    type: 'TEXT',
    defaultWidth: 180,
    defaultHeight: 40,
    defaultConfig: { fontSize: 16 },
  };
  const requestId = '20000000-0000-4000-8000-000000000002';
  const prisma = {
    screen: { findUnique: jest.fn() },
    widgetDefinition: { findMany: jest.fn() },
    tag: { findMany: jest.fn(), count: jest.fn() },
    projectCodeAsset: { findMany: jest.fn(), findFirst: jest.fn() },
  };
  const gateway = { complete: jest.fn(), status: jest.fn() };
  let service: DesignerAgentService;
  const input: ChatAgentDto = {
    requestId,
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
  };
  const issueApproval = async (screenId = id) => {
    gateway.complete.mockResolvedValueOnce({
      model: 'test',
      content: JSON.stringify({
        message: 'Kế hoạch đã sẵn sàng.',
        readyToDesign: true,
      }),
    });
    const result = await service.chat(screenId, {
      ...input,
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
    service = new DesignerAgentService(
      prisma as unknown as PrismaService,
      gateway as unknown as AgentGatewayService,
    );
    input.approvedPlanId = await issueApproval();
    gateway.complete.mockClear();
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });
  it('returns a normalized proposal, current draft and enabled skills without persisting', async () => {
    const result = await service.chat(id, input);
    expect(result.kind).toBe('proposal');
    if (result.kind !== 'proposal') throw new Error('Expected proposal');
    expect(result.revision).toBe(4);
    expect(result.normalizedProposal.design.widgets[0].position).toMatchObject({
      width: 180,
      height: 40,
    });
    const messages = JSON.stringify(gateway.complete.mock.calls[0][1]);
    expect(messages).toContain('user has already approved the plan');
    expect(messages).toContain('Blue titles');
    expect(messages).not.toContain('SECRET_DISABLED_SKILL');
    expect(result.appliedSkills).toEqual(['Use blue']);
  });
  it('rejects invalid JSON and releases the request lock', async () => {
    gateway.complete.mockResolvedValueOnce({
      model: 'test',
      content: 'invalid',
    });
    await expect(service.chat(id, input)).rejects.toThrow(BadGatewayException);
    input.approvedPlanId = await issueApproval();
    await expect(service.chat(id, input)).resolves.toMatchObject({
      valid: true,
    });
  });
  it.each([
    {},
    { assistantMessage: 'x', design: null },
    { assistantMessage: 'x', design: { widgets: 'bad' } },
  ])('rejects malformed AI schema %j', async (raw) => {
    gateway.complete.mockResolvedValueOnce({
      model: 'test',
      content: JSON.stringify(raw),
    });
    await expect(service.chat(id, input)).rejects.toThrow(BadGatewayException);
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
    const result = await service.chat(id, input);
    expect(result.kind).toBe('proposal');
    if (result.kind !== 'proposal') throw new Error('Expected proposal');
    expect(result.normalizedProposal.design.screen).toEqual({
      name: undefined,
      description: undefined,
      background: '#fff',
    });
  });
  it('prevents overlapping model requests for one screen', async () => {
    let resolve: (value: { model: string; content: string }) => void;
    gateway.complete.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const pending = service.chat(id, input);
    await new Promise((done) => setImmediate(done));
    await expect(service.chat(id, input)).rejects.toThrow(ConflictException);
    resolve!({
      model: 'test',
      content: JSON.stringify({
        assistantMessage: 'x',
        design: { widgets: [] },
      }),
    });
    await pending;
  });
  it('rejects design without a valid approval for the same screen', async () => {
    await expect(
      service.chat(id, { ...input, approvedPlanId: undefined }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.chat(id, { ...input, approvedPlanId: randomUUID() }),
    ).rejects.toThrow(ConflictException);
    await expect(
      service.chat('30000000-0000-4000-8000-000000000003', input),
    ).rejects.toThrow(ConflictException);
  });
  it('supports multiple approved plans and consumes each plan once', async () => {
    const firstPlanId = input.approvedPlanId!;
    const secondPlanId = await issueApproval();
    await expect(
      service.chat(id, { ...input, approvedPlanId: firstPlanId }),
    ).resolves.toMatchObject({ kind: 'proposal' });
    await expect(
      service.chat(id, { ...input, approvedPlanId: firstPlanId }),
    ).rejects.toThrow(ConflictException);
    await expect(
      service.chat(id, { ...input, approvedPlanId: secondPlanId }),
    ).resolves.toMatchObject({ kind: 'proposal' });
  });
  it('expires approved plans after 30 minutes', async () => {
    const issuedAt = new Date('2030-01-01T00:00:00.000Z').getTime();
    const now = jest.spyOn(Date, 'now').mockReturnValue(issuedAt);
    const validPlanId = await issueApproval();

    now.mockReturnValue(issuedAt + 30 * 60 * 1000 - 1);
    await expect(
      service.chat(id, { ...input, approvedPlanId: validPlanId }),
    ).resolves.toMatchObject({ kind: 'proposal' });

    const expiredPlanId = await issueApproval();
    now.mockReturnValue(issuedAt + 60 * 60 * 1000 - 1);
    await expect(
      service.chat(id, { ...input, approvedPlanId: expiredPlanId }),
    ).rejects.toThrow(ConflictException);
  });
  it('keeps at most 20 approved plans per screen', async () => {
    jest
      .spyOn(Date, 'now')
      .mockReturnValue(new Date('2030-01-01T00:00:00.000Z').getTime());
    const planIds: string[] = [];
    for (let index = 0; index < 21; index += 1) {
      planIds.push(await issueApproval());
    }

    await expect(
      service.chat(id, { ...input, approvedPlanId: planIds[0] }),
    ).rejects.toThrow(ConflictException);
    await expect(
      service.chat(id, { ...input, approvedPlanId: planIds.at(-1) }),
    ).resolves.toMatchObject({ kind: 'proposal' });
  });
  it('sends draft as text context and reports no images when discuss has none', async () => {
    gateway.complete.mockResolvedValueOnce({
      model: 'test',
      content: JSON.stringify({ message: 'Cần làm rõ.', readyToDesign: false }),
    });
    const result = await service.chat(id, {
      ...input,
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
    const result = await service.chat(id, {
      ...input,
      mode: 'discuss',
      prompt: 'Hãy tạo giao diện giám sát',
      draft: {
        screen: { name: 'Canvas hiện tại', background: '#123456' },
        widgets: [],
      },
      images: [image],
    });
    expect(result).toMatchObject({
      kind: 'message',
      readyToDesign: true,
      model: 'test',
    });
    expect(result).toHaveProperty('planId', expect.any(String));
    expect(result).not.toHaveProperty('normalizedProposal');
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
  it('returns greetings as non-ready discussion messages without calling AI', async () => {
    await expect(
      service.chat(id, { ...input, mode: 'discuss', prompt: 'Xin chào' }),
    ).resolves.toMatchObject({
      kind: 'message',
      readyToDesign: false,
    });
    expect(gateway.complete).not.toHaveBeenCalled();
  });
  it('cancels only the matching request and preserves a replacement lock', async () => {
    let rejectFirst!: (error: Error) => void;
    gateway.complete.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectFirst = reject;
        }),
    );
    const first = service.chat(id, input);
    await new Promise((done) => setImmediate(done));
    expect(service.cancel(id, '30000000-0000-4000-8000-000000000003')).toEqual({
      cancelled: false,
    });
    expect(service.cancel(id, requestId)).toEqual({ cancelled: true });
    expect(gateway.complete.mock.calls[0][3].signal.aborted).toBe(true);

    input.approvedPlanId = await issueApproval();
    let resolveSecond!: (value: { model: string; content: string }) => void;
    gateway.complete.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSecond = resolve;
        }),
    );
    const second = service.chat(id, { ...input });
    await new Promise((done) => setImmediate(done));
    rejectFirst(new Error('cancelled'));
    await expect(first).rejects.toThrow('cancelled');
    await expect(
      service.chat(id, {
        ...input,
        requestId: '50000000-0000-4000-8000-000000000005',
      }),
    ).rejects.toThrow(ConflictException);
    resolveSecond({
      model: 'test',
      content: JSON.stringify({
        assistantMessage: 'x',
        design: { widgets: [] },
      }),
    });
    await second;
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
    const pending = service.chat(id, input);
    await new Promise((done) => setImmediate(done));
    expect(service.cancel(id, requestId)).toEqual({ cancelled: true });
    continueValidation();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });
  it('requires request lifecycle fields and limits image URLs at the request boundary', async () => {
    const errors = await validate(
      plainToInstance(ChatAgentDto, {
        ...input,
        requestId: 'not-a-uuid',
        mode: 'invalid',
        approvedPlanId: 'not-a-uuid',
        draft: undefined,
        images: ['https://private-host/image'],
      }),
    );
    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining([
        'requestId',
        'mode',
        'approvedPlanId',
        'draft',
        'images',
      ]),
    );
  });
});
