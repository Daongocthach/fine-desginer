import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '../../../database/prisma.service';
import type { EventHandlersService } from '../../event-handlers/event-handlers.service';
import type { McpProjectToolContext } from './project-tool.types';
import {
  ScreenEventProjectTools,
  relabelHandlerError,
} from './screen-event-tools';

const projectId = '10000000-0000-4000-8000-000000000001';
const screenId = '20000000-0000-4000-8000-000000000001';
const popupScreenId = '20000000-0000-4000-8000-000000000002';
const scriptId = '30000000-0000-4000-8000-000000000001';
const tagRunId = '40000000-0000-4000-8000-000000000001';
const tagTempId = '40000000-0000-4000-8000-000000000002';

const ctx: McpProjectToolContext = {
  user: {
    id: 'user-1',
    username: 'engineer',
    role: 'ENGINEER',
    permissions: ['designer.access'],
    sessionId: 'pat:t',
  },
  tokenId: 't',
  projectId,
  screenId,
};

function setup() {
  const existing = [
    {
      id: 'h-open',
      projectId,
      screenId,
      event: 'SCREEN_OPEN',
      action: 'RUN_SCRIPT',
      target: null,
      config: { assetId: scriptId, function: 'onOpen' },
      sortOrder: 0,
    },
    {
      id: 'h-close',
      projectId,
      screenId,
      event: 'SCREEN_CLOSE',
      action: 'NOTIFY',
      target: null,
      config: { message: 'bye', tone: 'info' },
      sortOrder: 0,
    },
  ];
  const prisma = {
    projectCodeAsset: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          { id: scriptId, kind: 'SCRIPT', name: 'main/init.js' },
        ]),
    },
    tag: {
      findMany: jest.fn().mockResolvedValue([
        { id: tagRunId, name: 'Pump1_Run' },
        { id: tagTempId, name: 'Tank1_Temp' },
      ]),
    },
    screen: {
      findMany: jest.fn().mockResolvedValue([
        { id: screenId, name: 'Overview' },
        { id: popupScreenId, name: 'Pump Popup' },
      ]),
    },
    widget: {
      findMany: jest
        .fn()
        .mockResolvedValue([{ id: 'model-widget-1', name: 'Factory 3D' }]),
    },
  };
  const eventHandlers = {
    list: jest.fn().mockResolvedValue(existing),
    replace: jest.fn().mockImplementation((_pid, dto) =>
      Promise.resolve(
        dto.handlers.map((h: Record<string, unknown>, idx: number) => ({
          id: h.id ?? `new-${idx}`,
          event: h.event,
          action: h.action,
          target: h.target ?? null,
          config: h.config ?? {},
          sortOrder: h.sortOrder ?? idx,
        })),
      ),
    ),
  };
  const group = new ScreenEventProjectTools(
    prisma as unknown as PrismaService,
    eventHandlers as unknown as EventHandlersService,
  );
  const tool = (name: string) => group.tools.find((t) => t.name === name)!;
  return { prisma, eventHandlers, tool };
}

describe('ScreenEventProjectTools', () => {
  it('get_screen_events groups handlers by event and includes scriptName', async () => {
    const { tool } = setup();
    const res = (await tool('get_screen_events').run(ctx, {
      screenId,
    })) as Record<string, unknown>;
    expect(res).toMatchObject({
      screenId,
      events: {
        SCREEN_OPEN: [
          {
            id: 'h-open',
            action: 'RUN_SCRIPT',
            scriptName: 'main/init.js',
            config: { assetId: scriptId, function: 'onOpen' },
          },
        ],
        SCREEN_CLOSE: [
          {
            id: 'h-close',
            action: 'NOTIFY',
            config: { message: 'bye', tone: 'info' },
          },
        ],
      },
    });
  });

  it('set_screen_events replaces only the target event and resolves script, tag and screen names', async () => {
    const { tool, eventHandlers } = setup();
    const res = (await tool('set_screen_events').run(ctx, {
      screenId,
      event: 'SCREEN_OPEN',
      actions: [
        {
          action: 'RUN_SCRIPT',
          config: {
            script: 'main/init',
            function: 'onOpen',
            readTagIds: ['Tank1_Temp'],
            writeTagIds: ['Pump1_Run'],
          },
        },
        {
          action: 'WRITE_TAG',
          target: 'Pump1_Run',
          config: { mode: 'set', value: true },
        },
        {
          action: 'OPEN_POPUP',
          target: 'Pump Popup',
          config: { tagMap: { run: 'Pump1_Run' } },
        },
      ],
    })) as { actions: Array<Record<string, unknown>> };

    expect(eventHandlers.replace).toHaveBeenCalledWith(projectId, {
      screenId,
      handlers: [
        // SCREEN_CLOSE preserved untouched
        expect.objectContaining({ id: 'h-close', event: 'SCREEN_CLOSE' }),
        // New SCREEN_OPEN chain with resolved UUIDs
        {
          event: 'SCREEN_OPEN',
          action: 'RUN_SCRIPT',
          config: {
            assetId: scriptId,
            function: 'onOpen',
            readTagIds: [tagTempId],
            writeTagIds: [tagRunId],
          },
          sortOrder: 0,
        },
        {
          event: 'SCREEN_OPEN',
          action: 'WRITE_TAG',
          target: tagRunId,
          config: { mode: 'set', value: true },
          sortOrder: 1,
        },
        {
          event: 'SCREEN_OPEN',
          action: 'OPEN_POPUP',
          target: popupScreenId,
          config: { tagMap: { run: tagRunId } },
          sortOrder: 2,
        },
      ],
    });
    expect(res.actions).toHaveLength(3);
  });

  it('set_screen_events clears one event with empty array and rejects unknown events', async () => {
    const { tool, eventHandlers } = setup();
    const cleared = (await tool('set_screen_events').run(ctx, {
      screenId,
      event: 'SCREEN_OPEN',
      actions: [],
    })) as { actions: unknown[] };
    expect(cleared.actions).toEqual([]);
    expect(eventHandlers.replace).toHaveBeenCalledWith(projectId, {
      screenId,
      handlers: [
        expect.objectContaining({ id: 'h-close', event: 'SCREEN_CLOSE' }),
      ],
    });

    await expect(
      tool('set_screen_events').run(ctx, {
        screenId,
        event: 'CLICK',
        actions: [],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('set_screen_events numbers service errors within the event that was set', async () => {
    const { tool, eventHandlers } = setup();
    eventHandlers.replace.mockRejectedValueOnce(
      new BadRequestException(
        'Event handler 2: script "a.js" does not export a function "nope"',
      ),
    );
    await expect(
      tool('set_screen_events').run(ctx, {
        screenId,
        event: 'SCREEN_OPEN',
        actions: [{ action: 'ACK_ALARMS' }],
      }),
    ).rejects.toThrow(
      'Action 1 của sự kiện SCREEN_OPEN: script "a.js" does not export a function "nope"',
    );
  });

  it('relabelHandlerError names the event of a kept handler', () => {
    const error = relabelHandlerError(
      new BadRequestException(['Event handler 1: bad', 'Event handler 9: x']),
      [{ event: 'SCREEN_CLOSE', action: 'ACK_ALARMS', config: {} }],
      1,
      'SCREEN_OPEN',
    ) as BadRequestException;
    expect(error.message).toBe(
      'Handler có sẵn của sự kiện SCREEN_CLOSE: bad; Event handler 9: x',
    );
  });

  it('set_screen_events resolves FOCUS_3D target MODEL_3D widget by name', async () => {
    const { tool, eventHandlers } = setup();
    await tool('set_screen_events').run(ctx, {
      screenId,
      event: 'SCREEN_OPEN',
      actions: [
        {
          action: 'FOCUS_3D',
          target: 'Factory 3D',
          config: { partKey: 'CNC46', duration: 800 },
        },
      ],
    });
    expect(eventHandlers.replace).toHaveBeenCalledWith(projectId, {
      screenId,
      handlers: [
        expect.objectContaining({ id: 'h-close', event: 'SCREEN_CLOSE' }),
        {
          event: 'SCREEN_OPEN',
          action: 'FOCUS_3D',
          target: 'model-widget-1',
          config: { partKey: 'CNC46', duration: 800 },
          sortOrder: 0,
        },
      ],
    });
  });
});
