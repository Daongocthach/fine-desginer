import {
  ACTION_TYPES,
  MIN_TIMER_INTERVAL_MS,
  NOTIFY_TONES,
  WIDGET_EVENTS,
  WRITE_TAG_MODES,
} from '../../../hmi-core';
import { AgentProposalValidator } from '../agent-proposal-validator';
import { agentSystemPrompt } from './agent-loop-prompt';
import { AGENT_TOOLS, describeTools, runTool } from './agent-tools';
import { applyDesignOperations } from './design-operations';
import {
  OTHER_SCREEN_ID,
  SCREEN_ID,
  fakePrisma,
  tag,
  workspace,
} from './testing/agent-fixtures';
import type { PrismaService } from '../../../database/prisma.service';

const TAG_CMD = '10000000-0000-4000-8000-000000000001';
const TAG_WORD = '10000000-0000-4000-8000-000000000002';
const TAG_FLOAT = '10000000-0000-4000-8000-000000000003';
const TAG_RO = '10000000-0000-4000-8000-000000000004';
const SCRIPT_ID = '20000000-0000-4000-8000-000000000010';
const BROKEN_SCRIPT_ID = '20000000-0000-4000-8000-000000000011';

const button = (id: string, name = id, type = 'BUTTON') => ({
  id,
  name,
  type,
  position: { x: 0, y: 0, width: 120, height: 44, rotation: 0, zIndex: 0 },
  visible: true,
  locked: false,
  config: {},
  bindings: [],
  actions: [],
});

function setup(
  widgets = [button('btn-1', 'Start Pump'), button('btn-2', 'Stop Pump')],
) {
  const tags = [
    { ...tag(TAG_CMD, 'P101_Cmd', 'Boolean'), access: 'READ_WRITE' },
    { ...tag(TAG_WORD, 'P101_Word', 'Int32'), access: 'READ_WRITE' },
    { ...tag(TAG_FLOAT, 'P101_Speed', 'Float', 'Hz'), access: 'READ_WRITE' },
    { ...tag(TAG_RO, 'P101_Status', 'Boolean'), access: 'READ' },
  ];
  const scripts = [
    {
      id: SCRIPT_ID,
      name: 'pump_control.js',
      source: [
        'export function startPump(ctx) { return true; }',
        'export const stopPump = async (ctx) => {};',
        'function internalHelper() {}',
      ].join('\n'),
    },
    {
      id: BROKEN_SCRIPT_ID,
      name: 'broken.js',
      source: 'export function bad( {',
    },
  ];
  const prisma = {
    ...fakePrisma(tags),
    projectCodeAsset: {
      findMany: jest.fn(async () => scripts),
    },
    projectLanguage: {
      findMany: jest.fn(async () => [{ locale: 'vi' }, { locale: 'en' }]),
    },
  };
  return workspace(widgets, prisma);
}

describe('set_widget_actions tool', () => {
  it('describes events, actions, and config shapes from constants and appears in prompts', () => {
    const tool = AGENT_TOOLS.get('set_widget_actions');
    expect(tool).toBeDefined();
    expect(tool!.kind).toBe('propose');
    for (const event of WIDGET_EVENTS)
      expect(tool!.description).toContain(event);
    for (const action of ACTION_TYPES)
      expect(tool!.description).toContain(action);
    for (const mode of WRITE_TAG_MODES)
      expect(tool!.description).toContain(mode);
    for (const tone of NOTIFY_TONES) expect(tool!.description).toContain(tone);
    expect(tool!.description).toContain(String(MIN_TIMER_INTERVAL_MS));
    expect(describeTools()).toContain('set_widget_actions');
    const prompt = agentSystemPrompt([]);
    expect(prompt).toContain('set_widget_actions');
    expect(prompt).toContain('set_screen');
  });

  it('replaces, appends, preserves other events, and clears one event', async () => {
    const { draft, tools } = setup();

    const first = (await runTool(
      'set_widget_actions',
      {
        widgetId: 'btn-1',
        event: 'click',
        actions: [
          {
            action: 'WRITE_TAG',
            target: 'P101_Cmd',
            config: { mode: 'set', value: true },
          },
          {
            action: 'NOTIFY',
            config: { message: 'Pump started', tone: 'success' },
          },
        ],
      },
      tools,
    )) as { actions: { event: string; action: string; sortOrder: number }[] };

    expect(first.actions).toEqual([
      {
        event: 'CLICK',
        action: 'WRITE_TAG',
        target: TAG_CMD,
        config: { mode: 'set', value: true },
        sortOrder: 0,
      },
      {
        event: 'CLICK',
        action: 'NOTIFY',
        target: null,
        config: { message: 'Pump started', tone: 'success' },
        sortOrder: 1,
      },
    ]);

    await runTool(
      'set_widget_actions',
      {
        widgetId: 'btn-1',
        event: 'LOAD',
        actions: [{ action: 'ACK_ALARMS', config: {} }],
      },
      tools,
    );

    const appended = (await runTool(
      'set_widget_actions',
      {
        widgetId: 'btn-1',
        event: 'CLICK',
        mode: 'append',
        actions: [{ action: 'NAVIGATE_SCREEN', target: 'Home' }],
      },
      tools,
    )) as {
      actions: { action: string; target: string | null; sortOrder: number }[];
    };

    expect(appended.actions.map((a) => [a.action, a.sortOrder])).toEqual([
      ['WRITE_TAG', 0],
      ['NOTIFY', 1],
      ['NAVIGATE_SCREEN', 2],
    ]);
    expect(appended.actions[2].target).toBe(OTHER_SCREEN_ID);
    expect(draft.widget('btn-1').actions).toHaveLength(4);

    // Clearing CLICK keeps LOAD untouched.
    const cleared = (await runTool(
      'set_widget_actions',
      {
        widgetId: 'btn-1',
        event: 'CLICK',
        mode: 'replace',
        actions: [],
      },
      tools,
    )) as { actions: unknown[] };

    expect(cleared.actions).toEqual([]);
    expect(draft.widget('btn-1').actions).toEqual([
      expect.objectContaining({ event: 'LOAD', action: 'ACK_ALARMS' }),
    ]);
  });

  it('supports batch items and fails atomically on error', async () => {
    const { draft, tools } = setup();

    const batch = (await runTool(
      'set_widget_actions',
      {
        items: [
          {
            widgetId: 'btn-1',
            event: 'PRESS',
            actions: [
              {
                action: 'WRITE_TAG',
                target: 'P101_Cmd',
                config: { mode: 'set', value: 1 },
              },
            ],
          },
          {
            widgetId: 'btn-2',
            event: 'RELEASE',
            actions: [
              {
                action: 'WRITE_TAG',
                target: TAG_CMD,
                config: { mode: 'set', value: 0 },
              },
            ],
          },
        ],
      },
      tools,
    )) as { items: { widgetId: string; event: string }[] };

    expect(batch.items).toHaveLength(2);
    expect(draft.widget('btn-1').actions).toHaveLength(1);
    expect(draft.widget('btn-2').actions).toHaveLength(1);

    // Second item invalid -> first widget must not be mutated.
    await expect(
      runTool(
        'set_widget_actions',
        {
          items: [
            {
              widgetId: 'btn-1',
              event: 'CLICK',
              actions: [{ action: 'NOTIFY', config: { message: 'ok' } }],
            },
            {
              widgetId: 'btn-2',
              event: 'INVALID_EVENT',
              actions: [],
            },
          ],
        },
        tools,
      ),
    ).rejects.toThrow('INVALID_EVENT');
    expect(
      (draft.widget('btn-1').actions ?? []).filter((a) => a.event === 'CLICK'),
    ).toEqual([]);

    // Rejects > 50 items.
    await expect(
      runTool(
        'set_widget_actions',
        {
          items: Array.from({ length: 51 }, () => ({
            widgetId: 'btn-1',
            event: 'CLICK',
            actions: [],
          })),
        },
        tools,
      ),
    ).rejects.toThrow('50');
  });

  it('resolves RUN_SCRIPT by script name or id and checks exported functions', async () => {
    const { tools } = setup();

    const byName = (await runTool(
      'set_widget_actions',
      {
        widgetId: 'btn-1',
        event: 'CLICK',
        actions: [
          {
            action: 'RUN_SCRIPT',
            config: {
              assetId: 'pump_control.js',
              function: 'stopPump',
              args: { force: true },
              readTagIds: ['P101_Status'],
              writeTagIds: ['P101_Cmd'],
            },
          },
        ],
      },
      tools,
    )) as { actions: { config: Record<string, unknown> }[] };

    expect(byName.actions[0].config).toEqual({
      assetId: SCRIPT_ID,
      function: 'stopPump',
      args: { force: true },
      readTagIds: [TAG_RO],
      writeTagIds: [TAG_CMD],
    });

    // Unexported function lists available exports.
    await expect(
      runTool(
        'set_widget_actions',
        {
          widgetId: 'btn-1',
          event: 'CLICK',
          actions: [
            {
              action: 'RUN_SCRIPT',
              config: { assetId: SCRIPT_ID, function: 'internalHelper' },
            },
          ],
        },
        tools,
      ),
    ).rejects.toThrow(/startPump, stopPump/);

    // Missing script lists available scripts.
    await expect(
      runTool(
        'set_widget_actions',
        {
          widgetId: 'btn-1',
          event: 'CLICK',
          actions: [
            {
              action: 'RUN_SCRIPT',
              config: { assetId: 'missing.js', function: 'run' },
            },
          ],
        },
        tools,
      ),
    ).rejects.toThrow(/pump_control\.js/);

    // Syntax error in script is reported clearly.
    await expect(
      runTool(
        'set_widget_actions',
        {
          widgetId: 'btn-1',
          event: 'CLICK',
          actions: [
            {
              action: 'RUN_SCRIPT',
              config: { assetId: 'broken.js', function: 'bad' },
            },
          ],
        },
        tools,
      ),
    ).rejects.toThrow(/Lỗi cú pháp/);

    // Read-only tag refused in writeTagIds.
    await expect(
      runTool(
        'set_widget_actions',
        {
          widgetId: 'btn-1',
          event: 'CLICK',
          actions: [
            {
              action: 'RUN_SCRIPT',
              config: {
                assetId: SCRIPT_ID,
                function: 'startPump',
                writeTagIds: ['P101_Status'],
              },
            },
          ],
        },
        tools,
      ),
    ).rejects.toThrow(/chỉ đọc/);
  });

  it('validates WRITE_TAG mode, bit, value and tag type', async () => {
    const { tools } = setup();

    // Valid toggle, increment, bit-set on integer tag, and set with false/0.
    const ok = (await runTool(
      'set_widget_actions',
      {
        widgetId: 'btn-1',
        event: 'CLICK',
        actions: [
          {
            action: 'WRITE_TAG',
            target: 'P101_Cmd',
            config: { mode: 'set', value: false },
          },
          {
            action: 'WRITE_TAG',
            target: 'P101_Cmd',
            config: { mode: 'toggle' },
          },
          {
            action: 'WRITE_TAG',
            target: 'P101_Word',
            config: { mode: 'increment', value: 5 },
          },
          {
            action: 'WRITE_TAG',
            target: 'P101_Word',
            config: { mode: 'bit-set', bit: 3 },
          },
        ],
      },
      tools,
    )) as { actions: unknown[] };
    expect(ok.actions).toHaveLength(4);

    // Missing value for mode "set".
    await expect(
      runTool(
        'set_widget_actions',
        {
          widgetId: 'btn-1',
          event: 'CLICK',
          actions: [
            {
              action: 'WRITE_TAG',
              target: 'P101_Cmd',
              config: { mode: 'set' },
            },
          ],
        },
        tools,
      ),
    ).rejects.toThrow('config.value');

    // Invalid bit index.
    await expect(
      runTool(
        'set_widget_actions',
        {
          widgetId: 'btn-1',
          event: 'CLICK',
          actions: [
            {
              action: 'WRITE_TAG',
              target: 'P101_Word',
              config: { mode: 'bit-toggle', bit: 32 },
            },
          ],
        },
        tools,
      ),
    ).rejects.toThrow('config.bit');

    // Bit mode on float tag refused.
    await expect(
      runTool(
        'set_widget_actions',
        {
          widgetId: 'btn-1',
          event: 'CLICK',
          actions: [
            {
              action: 'WRITE_TAG',
              target: 'P101_Speed',
              config: { mode: 'bit-clear', bit: 1 },
            },
          ],
        },
        tools,
      ),
    ).rejects.toThrow('số nguyên');
  });

  it('supports OPEN_POPUP with pending screen/tagMap, TIMER, SET_LANGUAGE, and enforces widget schema', async () => {
    const { tools } = setup([
      button('btn-1', 'Open Dialog'),
      button('nav-1', 'Nav', 'NAVIGATION_BUTTON'),
    ]);
    const popup = (await runTool(
      'create_screen',
      { name: 'PumpDialog', type: 'POPUP' },
      tools,
    )) as { id: string };

    const openResult = (await runTool(
      'set_widget_actions',
      {
        widgetId: 'btn-1',
        event: 'CLICK',
        actions: [
          {
            action: 'OPEN_POPUP',
            target: 'PumpDialog',
            config: { tagMap: { P101_Cmd: 'P101_Status' } },
          },
          { action: 'SET_LANGUAGE', config: { locale: 'en' } },
        ],
      },
      tools,
    )) as {
      actions: { target: string | null; config: Record<string, unknown> }[];
    };
    expect(openResult.actions[0].target).toBe(popup.id);
    expect(openResult.actions[0].config.tagMap).toEqual({
      [TAG_CMD]: TAG_RO,
    });

    // TIMER requires intervalMs >= 1000.
    await expect(
      runTool(
        'set_widget_actions',
        {
          widgetId: 'btn-1',
          event: 'TIMER',
          actions: [
            {
              action: 'NOTIFY',
              config: { message: 'tick', intervalMs: 500 },
            },
          ],
        },
        tools,
      ),
    ).rejects.toThrow('intervalMs');

    // SET_LANGUAGE rejects unknown project locale.
    await expect(
      runTool(
        'set_widget_actions',
        {
          widgetId: 'btn-1',
          event: 'CLICK',
          actions: [{ action: 'SET_LANGUAGE', config: { locale: 'ja' } }],
        },
        tools,
      ),
    ).rejects.toThrow('ja');

    // NAVIGATION_BUTTON only allows NAVIGATE_SCREEN (case-insensitive check).
    await expect(
      runTool(
        'set_widget_actions',
        {
          widgetId: 'nav-1',
          event: 'CLICK',
          actions: [{ action: 'NOTIFY', config: { message: 'no' } }],
        },
        tools,
      ),
    ).rejects.toThrow('NAVIGATION_BUTTON');

    const navOk = (await runTool(
      'set_widget_actions',
      {
        widgetId: 'nav-1',
        event: 'CLICK',
        actions: [{ action: 'NAVIGATE_SCREEN', target: 'Home' }],
      },
      tools,
    )) as { actions: { action: string; target: string }[] };
    expect(navOk.actions[0]).toMatchObject({
      action: 'NAVIGATE_SCREEN',
      target: OTHER_SCREEN_ID,
    });
  });

  it('creates FOCUS_3D actions targeting MODEL_3D widgets by name or id', async () => {
    const { tools } = setup([
      button('btn-1', 'Focus CNC46'),
      { ...button('model-1', 'Factory 3D', 'MODEL_3D'), locked: true },
    ]);

    const res = (await runTool(
      'set_widget_actions',
      {
        widgetId: 'btn-1',
        event: 'CLICK',
        actions: [
          {
            action: 'FOCUS_3D',
            target: 'Factory 3D',
            config: { partKey: 'CNC46', distance: 1.2, duration: 700 },
          },
        ],
      },
      tools,
    )) as { actions: { action: string; target: string; config: Record<string, unknown> }[] };
    expect(res.actions).toEqual([
      expect.objectContaining({
        action: 'FOCUS_3D',
        target: 'model-1',
        config: { partKey: 'CNC46', distance: 1.2, duration: 700 },
      }),
    ]);

    const homeRes = (await runTool(
      'set_widget_actions',
      {
        widgetId: 'btn-1',
        event: 'CLICK',
        actions: [{ action: 'FOCUS_3D', target: 'model-1', config: { view: 'home' } }],
      },
      tools,
    )) as { actions: { action: string; target: string; config: Record<string, unknown> }[] };
    expect(homeRes.actions[0]).toMatchObject({
      action: 'FOCUS_3D',
      target: 'model-1',
      config: { view: 'home' },
    });

    // Rejects non-MODEL_3D targets and missing config.
    await expect(
      runTool(
        'set_widget_actions',
        {
          widgetId: 'btn-1',
          event: 'CLICK',
          actions: [{ action: 'FOCUS_3D', target: 'btn-1', config: { view: 'home' } }],
        },
        tools,
      ),
    ).rejects.toThrow('MODEL_3D');
    await expect(
      runTool(
        'set_widget_actions',
        {
          widgetId: 'btn-1',
          event: 'CLICK',
          actions: [{ action: 'FOCUS_3D', target: 'model-1', config: {} }],
        },
        tools,
      ),
    ).rejects.toThrow('partKey');
  });

  it('surfaces widget actions clearly in read_widgets and get_screen_summary', async () => {
    const { tools } = setup();
    await runTool(
      'set_widget_actions',
      {
        widgetId: 'btn-1',
        event: 'CLICK',
        actions: [
          {
            action: 'WRITE_TAG',
            target: 'P101_Cmd',
            config: { mode: 'set', value: 1 },
          },
        ],
      },
      tools,
    );

    const read = (await runTool('read_widgets', { ids: ['btn-1'] }, tools)) as {
      id: string;
      actions: {
        event: string;
        action: string;
        target: string | null;
        config: Record<string, unknown>;
      }[];
    }[];
    expect(read[0].actions).toEqual([
      {
        event: 'CLICK',
        action: 'WRITE_TAG',
        target: TAG_CMD,
        config: { mode: 'set', value: 1 },
        sortOrder: 0,
      },
    ]);

    const summary = (await runTool('get_screen_summary', {}, tools)) as {
      widgets: {
        id: string;
        actions?: {
          event: string;
          action: string;
          target: string | null;
          config: Record<string, unknown>;
        }[];
      }[];
    };
    expect(summary.widgets.find((w) => w.id === 'btn-1')?.actions).toEqual([
      {
        event: 'CLICK',
        action: 'WRITE_TAG',
        target: TAG_CMD,
        config: { mode: 'set', value: 1 },
        sortOrder: 0,
      },
    ]);
  });
});

describe('set_screen tool', () => {
  it('keeps {background} backwards compatible and updates name, description, width, height', async () => {
    const { draft, tools } = setup([]);

    expect(
      await runTool('set_screen', { background: '#0f172a' }, tools),
    ).toEqual({ background: '#0f172a' });
    expect(draft.document.screen?.background).toBe('#0f172a');

    const updated = await runTool(
      'set_screen',
      {
        name: 'Overview',
        description: 'Main plant overview',
        width: 1920,
        height: 1080,
      },
      tools,
    );
    expect(updated).toEqual({
      name: 'Overview',
      description: 'Main plant overview',
      width: 1920,
      height: 1080,
    });
    expect(draft.document.screen).toMatchObject({
      background: '#0f172a',
      name: 'Overview',
      description: 'Main plant overview',
      width: 1920,
      height: 1080,
    });
    expect(draft.screen.name).toBe('Overview');
    expect(draft.screen.width).toBe(1920);
    expect(draft.screen.height).toBe(1080);

    // Renaming to the same screen's own name succeeds.
    await expect(
      runTool('set_screen', { name: 'Overview' }, tools),
    ).resolves.toEqual({ name: 'Overview' });

    // Summary reflects new metadata.
    const summary = (await runTool('get_screen_summary', {}, tools)) as {
      screen: Record<string, unknown>;
    };
    expect(summary.screen).toEqual({
      name: 'Overview',
      description: 'Main plant overview',
      width: 1920,
      height: 1080,
      background: '#0f172a',
    });

    // Diff and replay carry all updated screen fields.
    const validator = new AgentProposalValidator({} as PrismaService);
    const ops = validator.diffOperations(draft.base, draft.document);
    expect(ops).toEqual([
      {
        type: 'UPDATE_SCREEN',
        screen: {
          name: 'Overview',
          description: 'Main plant overview',
          background: '#0f172a',
          width: 1920,
          height: 1080,
        },
      },
    ]);
    const replayed = applyDesignOperations(draft.base, ops);
    expect(replayed.screen).toEqual(draft.document.screen);
  });

  it('rejects duplicate screen names and invalid inputs', async () => {
    const { tools } = setup([]);

    // "Home" already exists on OTHER_SCREEN_ID in fakePrisma.
    await expect(
      runTool('set_screen', { name: 'home' }, tools),
    ).rejects.toThrow('đã tồn tại');

    // Duplicate against a pending create_screen in the same draft.
    await runTool('create_screen', { name: 'Alarms' }, tools);
    await expect(
      runTool('set_screen', { name: 'Alarms' }, tools),
    ).rejects.toThrow('đã tồn tại');

    // Empty args or blank name or invalid dimensions rejected.
    await expect(runTool('set_screen', {}, tools)).rejects.toThrow();
    await expect(
      runTool('set_screen', { name: '   ' }, tools),
    ).rejects.toThrow();
    await expect(runTool('set_screen', { width: 0 }, tools)).rejects.toThrow();
    await expect(
      runTool('set_screen', { height: 20000 }, tools),
    ).rejects.toThrow();
    expect(SCREEN_ID).toBeTruthy();
  });
});
