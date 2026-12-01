import { AgentDraft } from './agent-draft';
import { createToolContext, runTool } from './agent-tools';
import type { PrismaService } from '../../../database/prisma.service';

const TYPES: [string, number, number, string[]][] = [
  ['PANEL', 320, 200, []],
  ['TEXT', 160, 32, ['text']],
  ['BUTTON', 120, 40, []],
  ['NAVIGATION_BUTTON', 160, 44, []],
  ['REALTIME_TREND', 480, 280, ['series']],
  ['CHART', 480, 280, ['series']],
  ['PROGRESS_BAR', 240, 24, ['value']],
  ['ICON', 120, 120, ['value']],
  ['ALARM_INFO', 480, 260, []],
  ['TAG_TABLE', 480, 260, []],
  ['DATETIME', 200, 32, []],
  ['LINE', 200, 2, []],
];

function setup(widgets: unknown[] = []) {
  const draft = new AgentDraft(
    { widgets: widgets as never, screen: {} },
    { id: 'screen', projectId: 'project', width: 1440, height: 900 },
  );
  const prisma = {
    tag: {
      findMany: jest.fn().mockResolvedValue([
        { id: 'tag1', name: 'Flow' },
        { id: 'tag2', name: 'Pressure' },
      ]),
    },
    screen: {
      findMany: jest.fn().mockResolvedValue([{ id: 'screen2', name: 'Alarms', type: 'PAGE' }]),
    },
    widgetDefinition: {
      findMany: jest.fn().mockResolvedValue(
        TYPES.map(([type, defaultWidth, defaultHeight, bindable]) => ({
          type,
          name: type,
          category: 'basic',
          description: '',
          defaultWidth,
          defaultHeight,
          defaultConfig: {},
          propertySchema: { bindable },
        })),
      ),
    },
  } as unknown as PrismaService;
  return { draft, context: createToolContext(prisma, draft, { explicitTags: true }) };
}

const dashboard = {
  kind: 'column',
  children: [
    {
      kind: 'row',
      justify: 'between',
      children: [{ kind: 'title', text: 'Trạm bơm' }, { kind: 'datetime' }],
    },
    {
      kind: 'grid',
      columns: 3,
      children: [
        { kind: 'metric', label: 'Lưu lượng', value: 12, unit: 'm³/h', tag: 'Flow' },
        { kind: 'metric', label: 'Áp suất', value: 3.2, unit: 'bar' },
        { kind: 'metric', label: 'Trạng thái', value: 'Chạy' },
      ],
    },
    {
      kind: 'row',
      height: 'fill',
      children: [
        { kind: 'card', title: 'Xu hướng', grow: 2, children: [{ kind: 'trend', tags: ['Flow', 'Pressure'], height: 'fill' }] },
        { kind: 'card', title: 'Cảnh báo', children: [{ kind: 'alarms', height: 'fill' }, { kind: 'button', text: 'Xem tất cả', screen: 'Alarms' }] },
      ],
    },
  ],
};

const inside = (box: Record<string, number>, parent: Record<string, number>) =>
  box.x >= parent.x - 1 &&
  box.y >= parent.y - 1 &&
  box.x + box.width <= parent.x + parent.width + 1 &&
  box.y + box.height <= parent.y + parent.height + 1;

describe('build_layout', () => {
  it('builds a nested, bound dashboard that stays inside the screen', async () => {
    const { draft, context } = setup();
    const result = (await runTool('build_layout', { root: dashboard }, context)) as {
      widgets: { id: string; type: string }[];
    };
    expect(result.widgets.length).toBeGreaterThan(10);
    const byId = new Map(draft.widgets.map((widget) => [widget.id!, widget]));
    for (const widget of draft.widgets) {
      const box = widget.position as unknown as Record<string, number>;
      expect(inside(box, { x: 0, y: 0, width: 1440, height: 900 })).toBe(true);
      const parent = widget.parentWidgetId ? byId.get(widget.parentWidgetId) : undefined;
      if (parent) expect(inside(box, parent.position as unknown as Record<string, number>)).toBe(true);
    }
    // Only the root sits at the screen level.
    expect(draft.widgets.filter((widget) => !widget.parentWidgetId)).toHaveLength(1);
    const names = draft.widgets.map((widget) => widget.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);

    const trend = draft.widgets.find((widget) => widget.type === 'REALTIME_TREND')!;
    expect(JSON.stringify(trend.config)).toContain('tag1');
    expect(trend.position!.height).toBeGreaterThan(300);
    const kpi = draft.widgets.find((widget) => (widget.config?.textTemplate as { source?: string })?.source);
    expect(JSON.stringify(kpi!.config!.textTemplate)).toContain('tag1');
    expect(draft.widgets.some((widget) => widget.config?.text === 'm³/h')).toBe(true);
    const button = draft.widgets.find((widget) => widget.type === 'BUTTON')!;
    expect(JSON.stringify(button.actions)).toContain('screen2');
  });

  it('names the node that does not fit', async () => {
    const { context } = setup();
    const tall = {
      kind: 'column',
      children: Array.from({ length: 6 }, () => ({ kind: 'alarms' })),
    };
    await expect(runTool('build_layout', { root: tall }, context)).rejects.toThrow(/Layout is \d+px tall/);
  });

  it('rejects unknown tags without changing the draft', async () => {
    const { draft, context } = setup();
    const root = { kind: 'column', children: [{ kind: 'trend', tags: ['Nope'] }] };
    await expect(runTool('build_layout', { root }, context)).rejects.toThrow();
    expect(draft.widgets).toHaveLength(0);
  });

  it('asks for a region when the screen is not empty', async () => {
    const { context } = setup([
      {
        id: 'w1',
        type: 'TEXT',
        name: 'Old',
        parentWidgetId: null,
        position: { x: 0, y: 0, width: 100, height: 30, rotation: 0 },
        config: {},
        visible: true,
        locked: false,
        bindings: [],
        actions: [],
      },
    ]);
    await expect(runTool('build_layout', { root: dashboard }, context)).rejects.toThrow(/region/);
    await expect(
      runTool('build_layout', { root: { kind: 'row', children: [{ kind: 'title', text: 'A' }] }, region: { x: 24, y: 60, width: 800, height: 60 } }, context),
    ).resolves.toBeTruthy();
  });

  it('explains unknown kinds', async () => {
    const { context } = setup();
    await expect(runTool('build_layout', { root: { kind: 'carousel' } }, context)).rejects.toThrow(/Kinds: column/);
  });
});
