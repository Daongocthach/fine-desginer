import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { convertLegacyScreen, collectReferences } from './index';
import {
  ACTION_TYPES,
  actionTagReferences,
  SCREEN_EVENTS,
  WIDGET_EVENTS,
  migrateLegacyScript,
  normalizeActionType,
  normalizeEventName,
  sortActions,
  type ActionLike,
} from './script-actions';

interface Fixture {
  assetId: string;
  widgets: Array<{
    name: string;
    widget: {
      type: string;
      config: Record<string, unknown>;
      actions?: ActionLike[];
    };
    expected: { config: Record<string, unknown>; added: ActionLike[] };
  }>;
  eventNames: Record<string, string>;
  actionNames: Record<string, string>;
}

const fixture = JSON.parse(
  readFileSync(join(__dirname, 'script-actions.fixtures.json'), 'utf8'),
) as Fixture;

describe('migrateLegacyScript (shared fixture)', () => {
  it.each(fixture.widgets.map((item) => [item.name, item] as const))(
    '%s',
    (_name, item) => {
      const result = migrateLegacyScript(item.widget);
      expect(result.config).toEqual(item.expected.config);
      expect(result.added).toEqual(item.expected.added);
      expect(result.changed).toBe(true);
    },
  );

  it('turns onClick, onLoad and onChange widgets into 3 actions; a second run adds nothing', () => {
    const widgets = fixture.widgets.slice(0, 3).map((item) => ({
      ...item.widget,
      actions: [...(item.widget.actions ?? [])],
    }));
    const first = widgets.map((widget) => migrateLegacyScript(widget));
    expect(
      first.flatMap((result) => result.added.map((action) => action.event)),
    ).toEqual(['CLICK', 'LOAD', 'VALUE_CHANGE']);
    for (const result of first)
      expect(
        Object.keys(result.config).filter((key) => key.startsWith('script')),
      ).toEqual([]);
    // Second run on the migrated rows: no legacy keys, nothing changes.
    const second = widgets.map((widget, index) =>
      migrateLegacyScript({
        ...widget,
        config: first[index].config,
        actions: [...widget.actions, ...first[index].added],
      }),
    );
    expect(
      second.every((result) => !result.changed && result.added.length === 0),
    ).toBe(true);
    // Same rows with the keys still present (crash between the two writes): still no duplicate.
    const replay = widgets.map((widget, index) =>
      migrateLegacyScript({
        ...widget,
        actions: [...widget.actions, ...first[index].added],
      }),
    );
    expect(replay.flatMap((result) => result.added)).toEqual([]);
  });

  it('leaves widgets without legacy keys untouched', () => {
    const config = { text: 'a' };
    expect(migrateLegacyScript({ type: 'TEXT', config })).toEqual({
      config,
      added: [],
      changed: false,
    });
  });
});

describe('event and action names', () => {
  it('normalizes aliases', () => {
    expect(
      ['click', 'onClick', 'value-change', 'LOAD'].map(normalizeEventName),
    ).toEqual(['CLICK', 'CLICK', 'VALUE_CHANGE', 'LOAD']);
    expect(
      ['navigate', 'openPopup', 'write_tag', 'runScript', 'RUN_SCRIPT'].map(
        normalizeActionType,
      ),
    ).toEqual([
      'NAVIGATE_SCREEN',
      'OPEN_POPUP',
      'WRITE_TAG',
      'RUN_SCRIPT',
      'RUN_SCRIPT',
    ]);
  });

  it('normalizes the shared fixture names (SCADA events and actions)', () => {
    for (const [input, expected] of Object.entries(fixture.eventNames))
      expect(normalizeEventName(input)).toBe(expected);
    for (const [input, expected] of Object.entries(fixture.actionNames))
      expect(normalizeActionType(input)).toBe(expected);
  });

  it('lists the new events and actions', () => {
    expect(WIDGET_EVENTS).toEqual(
      expect.arrayContaining(['PRESS', 'RELEASE', 'WHILE_PRESSED', 'KEY']),
    );
    expect(SCREEN_EVENTS).toEqual(
      expect.arrayContaining([
        'CONNECTION_LOST',
        'CONNECTION_RESTORED',
        'ALARM_RAISED',
        'ALARM_CLEARED',
      ]),
    );
    expect(ACTION_TYPES).toEqual(
      expect.arrayContaining(['ACK_ALARMS', 'NOTIFY', 'SET_LANGUAGE']),
    );
  });

  it('sorts by sortOrder and keeps the original order on ties', () => {
    const actions = [
      { id: 'b', sortOrder: 1 },
      { id: 'a', sortOrder: 0 },
      { id: 'c', sortOrder: 1 },
      { id: 'd' },
    ];
    expect(sortActions(actions).map((action) => action.id)).toEqual([
      'a',
      'd',
      'b',
      'c',
    ]);
  });
});

describe('script tag references', () => {
  const TAG_R = 'e0000000-0000-4000-8000-0000000000a1';
  const TAG_W = 'e0000000-0000-4000-8000-0000000000a2';
  const TAG_X = 'e0000000-0000-4000-8000-0000000000a3';

  it('counts declared script tags and write actions of any event', () => {
    expect(
      actionTagReferences([
        {
          event: 'CLICK',
          action: 'RUN_SCRIPT',
          config: {
            assetId: fixture.assetId,
            function: 'f',
            readTagIds: [TAG_R],
            writeTagIds: [TAG_W],
          },
        },
        { event: 'LOAD', action: 'WRITE_TAG', target: TAG_X },
        {
          event: 'CLICK',
          action: 'RUN_SCRIPT',
          config: { readTagIds: ['not-a-uuid'] },
        },
      ]),
    ).toEqual({
      tagIds: [TAG_R, TAG_W, TAG_X],
      writableTagIds: [TAG_W, TAG_X],
    });
  });

  it('converter keeps RUN_SCRIPT and non-click actions in meta, and their tags are referenced', () => {
    const widgetId = 'aaaaaaaa-0000-4000-8000-0000000000b1';
    const { document } = convertLegacyScreen(
      { id: 'screen', width: 100, height: 100 },
      [
        {
          id: widgetId,
          type: 'BUTTON',
          x: 0,
          y: 0,
          width: 10,
          height: 10,
          config: {
            scriptAssetId: fixture.assetId,
            scriptFunction: 'start',
            scriptEvent: 'onClick',
          },
          actions: [
            {
              id: 'aaaaaaaa-0000-4000-8000-0000000000c1',
              event: 'CLICK',
              action: 'WRITE_TAG',
              target: TAG_W,
              config: { mode: 'set', value: 1 },
              sortOrder: 0,
            },
            {
              event: 'LOAD',
              action: 'NAVIGATE_SCREEN',
              target: 'aaaaaaaa-0000-4000-8000-0000000000d1',
            },
            {
              event: 'CLICK',
              action: 'RUN_SCRIPT',
              config: {
                assetId: fixture.assetId,
                function: 'other',
                writeTagIds: [TAG_X],
              },
              sortOrder: 2,
            },
          ],
        },
      ],
    );
    const node = document.nodes[widgetId];
    expect(node.props).toEqual({});
    expect(
      node.actions?.map((action) => `${action.event}:${action.type}`),
    ).toEqual(['click:writeTag']);
    const kept = node.meta?.legacyActions as ActionLike[];
    expect(kept.map((action) => `${action.event}:${action.action}`)).toEqual([
      'LOAD:NAVIGATE_SCREEN',
      'CLICK:RUN_SCRIPT',
      'CLICK:RUN_SCRIPT',
    ]);
    expect(node.meta?.actionOrder).toEqual({
      'aaaaaaaa-0000-4000-8000-0000000000c1': 0,
    });
    const references = collectReferences(document.nodes);
    expect(references.writableTagIds.sort()).toEqual([TAG_W, TAG_X].sort());
  });
});
