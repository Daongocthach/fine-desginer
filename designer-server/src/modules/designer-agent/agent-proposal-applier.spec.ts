import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '../../database/prisma.service';
import type { ScreensService } from '../screens/screens.service';
import type { AgentConversationsService } from './agent-conversations.service';
import type { AgentIntegrations } from './agent-integrations';
import { AgentProposalApplier } from './agent-proposal-applier';
import type { AgentProposalValidator } from './agent-proposal-validator';
import type { ApplyAgentProposalDto } from './dto/agent-design-operation.dto';

const MAIN = '10000000-0000-4000-8000-000000000001';
const OTHER = '20000000-0000-4000-8000-000000000002';
const PLACEHOLDER = '30000000-0000-4000-8000-000000000003';
const CREATED = '40000000-0000-4000-8000-000000000004';
const PROJECT = '50000000-0000-4000-8000-000000000005';

const widget = (id: string) => ({
  id,
  name: id,
  type: 'TEXT',
  position: { x: 0, y: 0, width: 100, height: 40, rotation: 0, zIndex: 0 },
  config: { text: id },
});
const add = (id: string) => ({ type: 'ADD_WIDGET', widget: widget(id) });

describe('AgentProposalApplier with other screens', () => {
  function setup(failOn?: string) {
    const prisma = {
      screen: {
        findUnique: jest.fn(async () => ({ projectId: PROJECT })),
        findMany: jest.fn(async () => [{ id: MAIN, name: 'Main' }]),
        count: jest.fn(
          async (args: { where: { id: { in: string[] } } }) =>
            args.where.id.in.filter((id) => id !== 'foreign').length,
        ),
      },
    };
    const documents = new Map<string, unknown[]>([
      [MAIN, [widget('main')]],
      [OTHER, [widget('other')]],
      [CREATED, []],
    ]);
    const validator = {
      getContext: jest.fn(async (id: string) => ({
        screen: { id, designVersion: 3, widgets: documents.get(id) },
      })),
      documentFromContext: jest.fn(
        (context: { screen: { id: string; widgets: unknown[] } }) => ({
          screen: { name: context.screen.id },
          widgets: structuredClone(context.screen.widgets),
        }),
      ),
      savedBindings: jest.fn(() => new Set<string>()),
    };
    const saved: { id: string; widgets: string[]; source?: string }[] = [];
    const screens = {
      create: jest.fn(async () => ({ id: CREATED })),
      remove: jest.fn(async () => undefined),
      saveDesign: jest.fn(
        async (
          id: string,
          design: { widgets: { id: string }[] },
          options: { expectedVersion?: number },
        ) => {
          if (id === failOn && options.expectedVersion)
            throw new BadRequestException('cannot save');
          saved.push({ id, widgets: design.widgets.map((item) => item.id) });
          return { id, name: id === OTHER ? 'Other' : 'Main', widgets: [] };
        },
      ),
    };
    const conversations = { markApplied: jest.fn(async () => undefined) };
    const applier = new AgentProposalApplier(
      prisma as unknown as PrismaService,
      conversations as unknown as AgentConversationsService,
      validator as unknown as AgentProposalValidator,
      {} as AgentIntegrations,
      (async (_id: string, proposal: { design: unknown }) => ({
        valid: true,
        warnings: [],
        normalizedProposal: { design: proposal.design },
      })) as never,
      screens as unknown as ScreensService,
    );
    return { applier, saved, screens, conversations };
  }

  it('saves the other screens, then the main one', async () => {
    const { applier, saved, conversations } = setup();
    const result = await applier.apply(MAIN, 'user', {
      baseVersion: 3,
      operations: [add('main-new')],
      screenOperations: [
        { type: 'CREATE_SCREEN', screenId: PLACEHOLDER, name: 'Alarms' },
      ],
      screenDesigns: [
        { screenId: OTHER, operations: [add('other-new')] },
        { screenId: PLACEHOLDER, operations: [add('alarm-title')] },
      ],
      messageId: '60000000-0000-4000-8000-000000000006',
    } as unknown as ApplyAgentProposalDto);
    expect(saved).toEqual([
      { id: OTHER, widgets: ['other', 'other-new'] },
      { id: CREATED, widgets: ['alarm-title'] },
      { id: MAIN, widgets: ['main', 'main-new'] },
    ]);
    expect(result).toMatchObject({
      otherScreens: [
        { id: OTHER, name: 'Other' },
        { id: CREATED, name: 'Main' },
      ],
    });
    expect(conversations.markApplied).toHaveBeenCalledWith(
      { projectId: PROJECT, userId: 'user' },
      '60000000-0000-4000-8000-000000000006',
    );
  });

  it('restores the other screens when the main screen cannot be saved', async () => {
    const { applier, saved, screens } = setup(MAIN);
    await expect(
      applier.apply(MAIN, 'user', {
        baseVersion: 3,
        operations: [add('main-new')],
        screenDesigns: [{ screenId: OTHER, operations: [add('other-new')] }],
      } as unknown as ApplyAgentProposalDto),
    ).rejects.toThrow('cannot save');
    expect(saved).toEqual([
      { id: OTHER, widgets: ['other', 'other-new'] },
      { id: OTHER, widgets: ['other'] },
    ]);
    expect(screens.remove).not.toHaveBeenCalled();
  });

  it('refuses screens of another project', async () => {
    const { applier, saved } = setup();
    await expect(
      applier.apply(MAIN, 'user', {
        baseVersion: 3,
        operations: [],
        screenDesigns: [{ screenId: 'foreign', operations: [add('x')] }],
      } as unknown as ApplyAgentProposalDto),
    ).rejects.toThrow('không thuộc dự án');
    expect(saved).toEqual([]);
  });
});
