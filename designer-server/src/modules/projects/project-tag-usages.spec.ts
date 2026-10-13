import { collectTagUsages } from './project-tag-usages';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';
const GONE = '44444444-4444-4444-8444-444444444444';

describe('collectTagUsages', () => {
  it('lists uses, broken references and unused tags', () => {
    const report = collectTagUsages(
      [A, B, C],
      [{ id: 's1', name: 'Overview' }],
      [
        {
          id: 'w1',
          name: 'Pump',
          type: 'PUMP',
          screenId: 's1',
          config: { textTemplate: { variables: [{ tagId: B }] } },
          bindings: [
            {
              tagId: A,
              property: 'state',
              bindingType: 'READ',
              config: { formulaTags: { a: GONE } },
            },
          ],
          actions: [
            { event: 'CLICK', action: 'WRITE_TAG', target: A, config: {} },
          ],
        },
      ],
      [
        {
          id: 'h1',
          screenId: null,
          event: 'TAG_CHANGE',
          action: 'RUN_SCRIPT',
          target: null,
          config: { tagIds: [A] },
        },
      ],
    );
    expect(
      report.usages.map((usage) => `${usage.tagId}:${usage.kind}`).sort(),
    ).toEqual(
      [`${A}:binding`, `${A}:write`, `${A}:handler`, `${B}:config`].sort(),
    );
    expect(report.broken).toEqual([
      expect.objectContaining({
        tagId: GONE,
        kind: 'formula',
        screenName: 'Overview',
      }),
    ]);
    expect(report.unusedTagIds).toEqual([C]);
  });
});
