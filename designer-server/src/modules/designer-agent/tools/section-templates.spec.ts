import { AgentDraft } from './agent-draft';
import { createToolContext, runTool } from './agent-tools';
import type { PrismaService } from '../../../database/prisma.service';
import type { Rect } from './auto-layout-config';

function setup() {
  const draft = new AgentDraft(
    { widgets: [], screen: {} },
    { id: 'screen', projectId: 'project', width: 1440, height: 1000 },
  );
  const prisma = {
    tag: {
      findMany: jest
        .fn()
        .mockResolvedValue([{ id: 'tag1', name: 'Temperature' }]),
    },
  } as unknown as PrismaService;
  return { draft, context: createToolContext(prisma, draft) };
}
const region = { x: 40, y: 40, width: 1300, height: 900 };
const cases = [
  [
    'header',
    {
      title: 'Plant',
      subtitle: 'Overview',
      rightItems: [
        { type: 'DATETIME' },
        { type: 'LANGUAGE_SELECTOR' },
        { type: 'TEXT', text: 'Online' },
      ],
    },
  ],
  [
    'sidebar_nav',
    {
      items: [
        { label: 'Home', icon: 'house', targetScreen: 'home' },
        { label: 'Alarms' },
      ],
    },
  ],
  [
    'kpi_row',
    {
      cards: [
        { label: 'Temperature', tag: 'Temperature', unit: '°C', status: 'OK' },
        { label: 'Output', value: 42 },
      ],
    },
  ],
  [
    'card_grid',
    {
      columns: 2,
      cards: Array.from({ length: 3 }, (_, i) => ({
        title: `Card ${i}`,
        rows: [{ label: 'Value', value: 42, unit: 'kg' }],
      })),
    },
  ],
  [
    'form_card',
    {
      title: 'Sign in',
      logoSrc: '/logo.svg',
      eyebrow: 'Operator',
      description: 'Enter your details',
      fields: [
        { label: 'User', kind: 'text' },
        { label: 'Password', kind: 'password' },
        { label: 'Mode', kind: 'select' },
        { label: 'Remember', kind: 'checkbox' },
      ],
      submitLabel: 'Sign in',
      submitIcon: 'log-in',
    },
  ],
  ['table_panel', { title: 'Tags' }],
  ['trend_panel', { title: 'Temperature' }],
] as const;
function inside(a: Rect, p: Rect) {
  expect(a.width).toBeGreaterThan(0);
  expect(a.height).toBeGreaterThan(0);
  expect(a.x).toBeGreaterThanOrEqual(p.x - 1);
  expect(a.y).toBeGreaterThanOrEqual(p.y - 1);
  expect(a.x + a.width).toBeLessThanOrEqual(p.x + p.width + 1);
  expect(a.y + a.height).toBeLessThanOrEqual(p.y + p.height + 1);
}
describe('add_section', () => {
  it.each(cases)(
    'lays out %s inside its region without sibling overlaps',
    async (template, content) => {
      const { draft, context } = setup();
      const result = (await runTool(
        'add_section',
        { template, content, region },
        context,
      )) as { widgets: Array<{ id: string; box: Rect }> };
      expect(draft.widgets.length).toBeGreaterThan(1);
      for (const widget of draft.widgets) {
        const box = widget.position as Rect;
        inside(box, region);
        const parent = draft.widgets.find(
          (item) => item.id === widget.parentWidgetId,
        );
        if (parent) inside(box, parent.position as Rect);
        expect(
          result.widgets.find((item) => item.id === widget.id)!.box,
        ).toMatchObject(box);
        for (const sibling of draft.widgets) {
          if (
            sibling === widget ||
            sibling.parentWidgetId !== widget.parentWidgetId
          )
            continue;
          const other = sibling.position as Rect;
          expect(
            box.x + box.width <= other.x + 1 ||
              other.x + other.width <= box.x + 1 ||
              box.y + box.height <= other.y + 1 ||
              other.y + other.height <= box.y + 1,
          ).toBe(true);
        }
      }
      const before = structuredClone(draft.widgets);
      draft.relayout();
      expect(draft.widgets).toEqual(before);
    },
  );
  it('preserves login rhythm and centers the card', async () => {
    const { draft, context } = setup();
    await runTool(
      'add_section',
      { template: 'form_card', region, content: cases[4][1] },
      context,
    );
    const root = draft.widgets[0].position as Rect;
    expect(root.width).toBe(470);
    expect(root.x).toBe(region.x + (region.width - 470) / 2);
    const fields = draft.widgets.filter(
      (item) => item.type === 'PANEL' && item.name.startsWith('field:'),
    );
    for (const field of fields) {
      const [label, input] = draft.widgets.filter(
        (item) => item.parentWidgetId === field.id,
      );
      expect(label.position!.height).toBe(14);
      expect(input.position!.y! - label.position!.y! - 14).toBe(7);
      expect(input.position!.height).toBe(46);
      expect(input.position!.x).toBe(root.x + 30);
    }
    expect(fields[1].position!.y! - fields[0].position!.y!).toBe(81);
    expect(
      draft.widgets.find((item) => item.type === 'BUTTON')!.position!.height,
    ).toBe(48);
  });
  it.each(['DATA_TABLE', 'ALARM_LIST'])('supports %s', async (tableType) => {
    const { draft, context } = setup();
    await runTool(
      'add_section',
      {
        template: 'table_panel',
        region,
        content: { title: 'Data', tableType },
      },
      context,
    );
    expect(draft.widgets.some((item) => item.type === tableType)).toBe(true);
  });
  it('validates tags before mutating the draft', async () => {
    const { draft, context } = setup();
    await expect(
      runTool(
        'add_section',
        {
          template: 'kpi_row',
          content: { cards: [{ label: 'Missing', tag: 'Invented' }] },
        },
        context,
      ),
    ).rejects.toThrow('Invented');
    expect(draft.widgets).toHaveLength(0);
    await runTool(
      'add_section',
      {
        template: 'kpi_row',
        content: { cards: [{ label: 'Temperature', tag: 'Temperature' }] },
      },
      context,
    );
    expect(
      draft.widgets.find((item) => item.bindings?.length)!.bindings![0].tagId,
    ).toBe('tag1');
  });
  it('finds free space for successive sections', async () => {
    const { draft, context } = setup();
    for (let i = 0; i < 2; i++)
      await runTool(
        'add_section',
        { template: 'header', content: { title: 'Header' } },
        context,
      );
    const roots = draft.widgets.filter((item) => !item.parentWidgetId);
    expect(roots[1].position!.y).toBeGreaterThanOrEqual(
      roots[0].position!.y! + 72,
    );
  });
  it('centers a default form and reports unsupported password masking', async () => {
    const { draft, context } = setup();
    const result = (await runTool(
      'add_section',
      { template: 'form_card', content: cases[4][1] },
      context,
    )) as { warnings: string[] };
    expect(draft.widgets[0].position!.x).toBe((1440 - 470) / 2);
    expect(result.warnings.join(' ')).toContain('no password masking');
  });
  it('rejects undersized regions without mutation', async () => {
    const { draft, context } = setup();
    await expect(
      runTool(
        'add_section',
        {
          template: 'form_card',
          region: { ...region, height: 100 },
          content: cases[4][1],
        },
        context,
      ),
    ).rejects.toThrow('small');
    expect(draft.widgets).toHaveLength(0);
  });
});
