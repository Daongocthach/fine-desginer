import {
  collectReadTagIds,
  collectReferences,
  htmlTagReferences,
} from './document';
import { convertLegacyScreen, type LegacyWidget } from './legacy-converter';

const TAG_A = '00000000-0000-4000-8000-0000000000e1';
const TAG_B = '00000000-0000-4000-8000-0000000000e2';

function htmlWidget(config: Record<string, unknown>) {
  return {
    id: '00000000-0000-4000-8000-0000000000f1',
    type: 'HTML',
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    config,
    bindings: [],
    actions: [],
  } as unknown as LegacyWidget;
}

describe('HTML widget tag references', () => {
  it('reads every referenced tag and writes those marked `write`', () => {
    expect(
      htmlTagReferences({
        htmlTagRefs: [
          { name: 'Tank1.Level', tagId: TAG_A },
          { name: 'Pump1.Start', tagId: TAG_B, write: true },
          { name: 'Broken', tagId: 'nope' },
          null,
        ],
      }),
    ).toEqual({ tagIds: [TAG_A, TAG_B], writableTagIds: [TAG_B] });
    expect(htmlTagReferences({ htmlTagRefs: 'x' })).toEqual({
      tagIds: [],
      writableTagIds: [],
    });
    expect(htmlTagReferences(undefined)).toEqual({
      tagIds: [],
      writableTagIds: [],
    });
  });

  it('are references of the converted document', () => {
    const { document } = convertLegacyScreen(
      { id: 'screen', width: 800, height: 600 },
      [
        htmlWidget({
          htmlSource: '<span data-tag="Tank1.Level"></span>',
          htmlTagRefs: [
            { name: 'Tank1.Level', tagId: TAG_A },
            { name: 'Pump1.Start', tagId: TAG_B, write: true },
          ],
        }),
      ],
    );
    const references = collectReferences(document.nodes);
    expect(references.tagIds.sort()).toEqual([TAG_A, TAG_B]);
    expect(references.writableTagIds).toEqual([TAG_B]);
    expect(collectReadTagIds(document.nodes)).toEqual([TAG_A, TAG_B]);
  });
});
