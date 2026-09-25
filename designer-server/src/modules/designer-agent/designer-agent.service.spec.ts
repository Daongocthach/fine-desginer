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

describe('Designer agent', () => {
  const id = '10000000-0000-4000-8000-000000000001';
  const widget = { id, name: 'Title', type: 'TEXT', config: { text: 'Hello' } };
  const definition = {
    type: 'TEXT',
    defaultWidth: 180,
    defaultHeight: 40,
    defaultConfig: { fontSize: 16 },
  };
  const designIntent = {
    model: 'test',
    content: JSON.stringify({ intent: 'design' }),
  };
  const prisma = {
    screen: { findUnique: jest.fn() },
    widgetDefinition: { findMany: jest.fn() },
    tag: { findMany: jest.fn(), count: jest.fn() },
    projectCodeAsset: { findMany: jest.fn(), findFirst: jest.fn() },
  };
  const gateway = { complete: jest.fn(), status: jest.fn() };
  let service: DesignerAgentService;
  const input: ChatAgentDto = {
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
  beforeEach(() => {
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
    gateway.complete.mockImplementation(
      (_model: string | undefined, messages: unknown[]) =>
        Promise.resolve(
          JSON.stringify(messages).includes('Classify one user request')
            ? {
                model: 'test',
                content: JSON.stringify({ intent: 'design' }),
              }
            : {
                model: 'test',
                content: JSON.stringify({
                  assistantMessage: 'Title added',
                  design: { widgets: [widget] },
                }),
              },
        ),
    );
    service = new DesignerAgentService(
      prisma as unknown as PrismaService,
      gateway as unknown as AgentGatewayService,
    );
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
    const messages = JSON.stringify(gateway.complete.mock.calls[1][1]);
    expect(messages).toContain('Blue titles');
    expect(messages).not.toContain('SECRET_DISABLED_SKILL');
    expect(result.appliedSkills).toEqual(['Use blue']);
  });
  it('rejects invalid JSON and releases the request lock', async () => {
    gateway.complete.mockResolvedValueOnce(designIntent).mockResolvedValueOnce({
      model: 'test',
      content: 'invalid',
    });
    await expect(service.chat(id, input)).rejects.toThrow(BadGatewayException);
    await expect(service.chat(id, input)).resolves.toMatchObject({
      valid: true,
    });
  });
  it.each([
    {},
    { assistantMessage: 'x', design: null },
    { assistantMessage: 'x', design: { widgets: 'bad' } },
  ])('rejects malformed AI schema %j', async (raw) => {
    gateway.complete.mockResolvedValueOnce(designIntent).mockResolvedValueOnce({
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
    gateway.complete.mockResolvedValueOnce(designIntent).mockResolvedValueOnce({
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
    gateway.complete.mockResolvedValueOnce(designIntent).mockImplementationOnce(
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
  it('requires a draft and limits image URLs at the request boundary', async () => {
    const errors = await validate(
      plainToInstance(ChatAgentDto, {
        ...input,
        draft: undefined,
        images: ['https://private-host/image'],
      }),
    );
    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining(['draft', 'images']),
    );
  });
});
