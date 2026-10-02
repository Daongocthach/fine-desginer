import { Prisma } from '@prisma/client';
import { buildRoleView } from './runtime-access.service';
import { filterWidgetsForRole, widgetAllowed } from './widget-access';

const OPERATOR = '00000000-0000-4000-8000-0000000000a1';
const VIEWER = '00000000-0000-4000-8000-0000000000a2';
const TAG_READ = '00000000-0000-4000-8000-0000000000b1';
const TAG_WRITE = '00000000-0000-4000-8000-0000000000b2';
const TAG_PANEL = '00000000-0000-4000-8000-0000000000b3';

function widget(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    type: 'TEXT',
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    config: {},
    bindings: [],
    actions: [],
    ...extra,
  };
}

describe('widget access', () => {
  it('shows widgets without restriction to every role and anonymous viewers', () => {
    expect(widgetAllowed({}, null)).toBe(true);
    expect(widgetAllowed({ access: {} }, VIEWER)).toBe(true);
  });

  it('shows restricted widgets only to the listed roles', () => {
    const config = { access: { allowedRoleIds: [OPERATOR] } };
    expect(widgetAllowed(config, OPERATOR)).toBe(true);
    expect(widgetAllowed(config, VIEWER)).toBe(false);
    expect(widgetAllowed(config, null)).toBe(false);
    // An empty list hides the widget from everyone.
    expect(widgetAllowed({ access: { allowedRoleIds: [] } }, OPERATOR)).toBe(
      false,
    );
  });

  it('hides the children of a hidden container', () => {
    const rows = [
      widget('panel', {
        type: 'PANEL',
        config: { access: { allowedRoleIds: [OPERATOR] } },
      }),
      widget('child', { parentWidgetId: 'panel' }),
      widget('free'),
    ];
    expect(filterWidgetsForRole(rows, VIEWER).map((row) => row.id)).toEqual([
      'free',
    ]);
    expect(filterWidgetsForRole(rows, OPERATOR).map((row) => row.id)).toEqual([
      'panel',
      'child',
      'free',
    ]);
  });
});

describe('buildRoleView', () => {
  const snapshot = {
    format: 2,
    screens: [{ id: 'screen', width: 800, height: 600 }],
    documents: { screen: { nodes: { secret: {} } } },
    components: { 'c@1': {} },
    writableTagIds: [TAG_WRITE],
    widgetsByScreen: {
      screen: [
        widget('value', {
          bindings: [
            { property: 'text', tagId: TAG_READ, bindingType: 'READ' },
          ],
        }),
        widget('button', {
          type: 'BUTTON',
          config: { access: { allowedRoleIds: [OPERATOR] } },
          actions: [
            {
              event: 'click',
              action: 'WRITE_TAG',
              target: TAG_WRITE,
              config: { value: 1 },
            },
          ],
        }),
        widget('panel', {
          type: 'PANEL',
          config: { access: { allowedRoleIds: [OPERATOR] } },
        }),
        widget('inside', {
          parentWidgetId: 'panel',
          bindings: [
            { property: 'text', tagId: TAG_PANEL, bindingType: 'READ' },
          ],
        }),
      ],
    },
    translations: [
      { widgetId: 'value', property: 'text', locale: 'en', value: 'Value' },
      { widgetId: 'button', property: 'text', locale: 'en', value: 'Start' },
    ],
  } as unknown as Prisma.JsonValue;

  it('removes hidden widgets, their tags and translations for a lower role', () => {
    const view = buildRoleView('release', snapshot, VIEWER);
    const result = view.snapshot as unknown as {
      widgetsByScreen: Record<string, Array<{ id: string }>>;
      translations: Array<{ widgetId: string }>;
      documents: object;
      components: object;
      writableTagIds: string[];
    };
    expect(result.widgetsByScreen.screen.map((row) => row.id)).toEqual([
      'value',
    ]);
    expect(result.translations.map((item) => item.widgetId)).toEqual(['value']);
    expect(result.documents).toEqual({});
    expect(result.components).toEqual({});
    expect(result.writableTagIds).toEqual([]);
    expect([...view.readableTagIds]).toEqual([TAG_READ]);
    expect(view.writableTagIds.size).toBe(0);
  });

  it('keeps the restricted widgets and their tags for an allowed role', () => {
    const view = buildRoleView('release', snapshot, OPERATOR);
    const rows = (
      view.snapshot as unknown as {
        widgetsByScreen: Record<string, Array<{ id: string }>>;
      }
    ).widgetsByScreen.screen;
    expect(rows.map((row) => row.id)).toEqual([
      'value',
      'button',
      'panel',
      'inside',
    ]);
    expect([...view.readableTagIds].sort()).toEqual(
      [TAG_READ, TAG_WRITE, TAG_PANEL].sort(),
    );
    expect([...view.writableTagIds]).toEqual([TAG_WRITE]);
  });
});
