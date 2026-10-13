import { convertLegacyScreen } from './legacy-converter';
import {
  framePopupInstanceRows,
  popupInstanceRows,
  popupTagMapOf,
  popupTagMapProblem,
  remapTagIds,
} from './popup-params';
import type { LegacyWidget } from './legacy-converter';
import { collectReferences } from './document';

const P101_RUN = '11111111-1111-4111-8111-111111111111';
const P101_SPEED = '22222222-2222-4222-8222-222222222222';
const P102_RUN = '33333333-3333-4333-8333-333333333333';
const P102_SPEED = '44444444-4444-4444-8444-444444444444';
const POPUP = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const VALUE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OPENER = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

const rows: LegacyWidget[] = [
  { id: POPUP, type: 'POPUP' },
  {
    id: VALUE,
    type: 'NUMERIC_INPUT',
    parentWidgetId: POPUP,
    bindings: [
      { property: 'value', tagId: P101_RUN, bindingType: 'READ' },
      { property: 'setpoint', tagId: P101_SPEED, bindingType: 'TWO_WAY' },
    ],
  },
  {
    id: OPENER,
    type: 'BUTTON',
    actions: [
      {
        event: 'CLICK',
        action: 'OPEN_POPUP',
        target: POPUP,
        config: { tagMap: { [P101_RUN]: P102_RUN, [P101_SPEED]: P102_SPEED } },
      },
    ],
  },
];

describe('parameterized popups', () => {
  it('validates tag maps', () => {
    expect(popupTagMapProblem({ tagMap: { [P101_RUN]: P102_RUN } })).toBeNull();
    expect(popupTagMapProblem({ tagMap: { x: P102_RUN } })).toMatch(/tag ids/);
    expect(popupTagMapProblem({ tagMap: [] })).toMatch(/object/);
    expect(popupTagMapOf({ tagMap: { [P101_RUN]: P101_RUN } })).toBeUndefined();
  });

  it('expands the popup content with the tags its opener passes', () => {
    const instances = popupInstanceRows(rows);
    expect(instances).toHaveLength(1);
    expect(instances[0].bindings?.map((binding) => binding.tagId)).toEqual([
      P102_RUN,
      P102_SPEED,
    ]);
    const { document } = convertLegacyScreen(
      { id: 's', width: 100, height: 100 },
      instances,
    );
    const references = collectReferences(document.nodes);
    expect(references.tagIds.sort()).toEqual([P102_RUN, P102_SPEED].sort());
    expect(references.writableTagIds).toEqual([P102_SPEED]);
  });

  it('expands popups of a master screen opened from the screens it frames', () => {
    const master = rows.slice(0, 2);
    const screen = [rows[2]];
    const result = framePopupInstanceRows(
      [
        { id: 'screen', config: { masterScreenId: 'master' } },
        { id: 'master' },
      ],
      {
        screen,
        master,
      },
    );
    expect(Object.keys(result)).toEqual(['screen']);
    expect(result.screen[0].bindings?.[0].tagId).toBe(P102_RUN);
  });

  it('keeps the tag map in the screen document', () => {
    const { document } = convertLegacyScreen(
      { id: 's', width: 100, height: 100 },
      rows,
    );
    expect(document.nodes[OPENER].actions?.[0].config?.tagMap).toEqual({
      [P101_RUN]: P102_RUN,
      [P101_SPEED]: P102_SPEED,
    });
    expect(remapTagIds({ a: P101_RUN }, { [P101_RUN]: P102_RUN })).toEqual({
      a: P102_RUN,
    });
  });

  it('reads the extra tags of binding formulas', () => {
    const { document } = convertLegacyScreen(
      { id: 's', width: 100, height: 100 },
      [
        {
          id: VALUE,
          type: 'INDICATOR',
          bindings: [
            {
              property: 'color',
              tagId: P101_RUN,
              bindingType: 'READ',
              config: { formula: 'value && !a', formulaTags: { a: P102_RUN } },
            },
          ],
        },
      ],
    );
    expect(collectReferences(document.nodes).tagIds.sort()).toEqual(
      [P101_RUN, P102_RUN].sort(),
    );
    expect(
      document.nodes[VALUE].bindings?.color.transform?.formulaTags,
    ).toEqual({ a: P102_RUN });
  });
});
