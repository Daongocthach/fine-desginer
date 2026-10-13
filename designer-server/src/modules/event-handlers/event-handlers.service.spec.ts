import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { EventHandlersService } from './event-handlers.service';

const PROJECT = 'project';
const SCREEN = 'b0000000-0000-4000-8000-000000000001';
const ASSET = 'd0000000-0000-4000-8000-000000000001';

describe('EventHandlersService', () => {
  const tx = {
    screen: { findFirst: jest.fn() },
    eventHandler: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      deleteMany: jest.fn(),
      createMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    projectCodeAsset: { findMany: jest.fn() },
    tag: { findMany: jest.fn() },
  };
  const prisma = {
    $transaction: jest.fn((run: (client: typeof tx) => unknown) => run(tx)),
    eventHandler: { findMany: jest.fn(), deleteMany: jest.fn() },
  };
  const service = new EventHandlersService(prisma as unknown as PrismaService);

  beforeEach(() => {
    jest.clearAllMocks();
    tx.screen.findFirst.mockResolvedValue({ id: SCREEN });
    tx.eventHandler.findMany.mockResolvedValue([]);
    tx.projectCodeAsset.findMany.mockResolvedValue([
      {
        id: ASSET,
        name: 'tick.js',
        source: 'export async function tick(ctx) {}',
      },
    ]);
  });

  it('replaces the handlers of a screen in chain order', async () => {
    await service.replace(PROJECT, {
      screenId: SCREEN,
      handlers: [
        {
          event: 'timer',
          action: 'runScript',
          config: { intervalMs: 1000, assetId: ASSET, function: 'tick' },
        },
        {
          event: 'SCREEN_OPEN',
          action: 'WRITE_TAG',
          target: 'e0000000-0000-4000-8000-000000000001',
        },
        {
          event: 'TIMER',
          action: 'NAVIGATE_SCREEN',
          target: SCREEN,
          config: { intervalMs: 1000 },
        },
      ],
    });
    expect(tx.eventHandler.deleteMany).toHaveBeenCalledWith({
      where: { projectId: PROJECT, screenId: SCREEN },
    });
    const data = tx.eventHandler.createMany.mock.calls[0][0].data as Array<
      Record<string, unknown>
    >;
    expect(
      data.map(
        (row) =>
          `${String(row.event)}:${String(row.action)}:${String(row.sortOrder)}`,
      ),
    ).toEqual([
      'TIMER:RUN_SCRIPT:0',
      'SCREEN_OPEN:WRITE_TAG:0',
      'TIMER:NAVIGATE_SCREEN:1',
    ]);
  });

  it('rejects widget events, short timers, missing functions and foreign screens', async () => {
    await expect(
      service.replace(PROJECT, {
        screenId: SCREEN,
        handlers: [{ event: 'CLICK', action: 'CLOSE_POPUP' }],
      }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.replace(PROJECT, {
        screenId: SCREEN,
        handlers: [
          {
            event: 'TIMER',
            action: 'CLOSE_POPUP',
            config: { intervalMs: 100 },
          },
        ],
      }),
    ).rejects.toThrow('intervalMs');
    await expect(
      service.replace(PROJECT, {
        screenId: null,
        handlers: [
          {
            event: 'RUNTIME_START',
            action: 'RUN_SCRIPT',
            config: { assetId: ASSET, function: 'nope' },
          },
        ],
      }),
    ).rejects.toThrow('does not export');
    await expect(
      service.replace(PROJECT, {
        screenId: null,
        handlers: [{ event: 'SCREEN_OPEN', action: 'CLOSE_POPUP' }],
      }),
    ).rejects.toThrow(BadRequestException);
    tx.screen.findFirst.mockResolvedValue(null);
    await expect(
      service.replace(PROJECT, { screenId: SCREEN, handlers: [] }),
    ).rejects.toThrow('screen of this project');
    expect(tx.eventHandler.createMany).not.toHaveBeenCalled();
  });

  it('creates a project handler at the end of its chain', async () => {
    tx.eventHandler.count.mockResolvedValue(2);
    await service.create(PROJECT, {
      event: 'TAG_CHANGE',
      action: 'RUN_SCRIPT',
      config: {
        tagIds: ['e0000000-0000-4000-8000-000000000001'],
        assetId: ASSET,
        function: 'tick',
      },
    });
    expect(tx.eventHandler.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        projectId: PROJECT,
        screenId: null,
        event: 'TAG_CHANGE',
        action: 'RUN_SCRIPT',
        sortOrder: 2,
      }),
    });
  });

  it('updates and deletes only handlers of the project', async () => {
    tx.eventHandler.findFirst.mockResolvedValue(null);
    await expect(
      service.update(PROJECT, 'h', {
        event: 'RUNTIME_START',
        action: 'CLOSE_POPUP',
      }),
    ).rejects.toThrow(NotFoundException);
    prisma.eventHandler.deleteMany.mockResolvedValue({ count: 0 });
    await expect(service.remove(PROJECT, 'h')).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.eventHandler.deleteMany).toHaveBeenCalledWith({
      where: { id: 'h', projectId: PROJECT },
    });
  });
});
