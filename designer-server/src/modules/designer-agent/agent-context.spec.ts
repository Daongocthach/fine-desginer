import {
  ContextTag,
  compactTag,
  screenTagIds,
  searchWords,
  selectAgentTags,
} from './agent-context';

function tag(index: number, overrides: Partial<ContextTag> = {}): ContextTag {
  return {
    id: `tag-${index}`,
    name: `Tag${String(index).padStart(4, '0')}`,
    address: `ns=1;s=Live.Tag${index}`,
    dataType: 'Double',
    access: 'READ',
    unit: null,
    config: { index },
    ...overrides,
  };
}

describe('agent design context', () => {
  it('matches words without Vietnamese accents and drops request filler', () => {
    expect(
      searchWords('Tạo màn hình giám sát Bơm nước, áp suất Đầu vào'),
    ).toEqual(['giam', 'sat', 'bom', 'nuoc', 'ap', 'suat', 'vao']);
  });

  it('sends a short tag form with its area/category instead of the full config', () => {
    expect(
      compactTag(
        tag(1, {
          name: 'Pump1_Pressure',
          unit: 'bar',
          config: {
            area: 'Khu vực A',
            categoryName: 'Áp suất',
            nodeClass: 'Variable',
            path: ['a', 'b'],
          },
        }),
      ),
    ).toEqual({
      id: 'tag-1',
      name: 'Pump1_Pressure',
      dataType: 'Double',
      access: 'READ',
      unit: 'bar',
      address: 'ns=1;s=Live.Tag1',
      group: 'Khu vực A / Áp suất',
    });
  });

  it('sends every tag of a small project', () => {
    const tags = [tag(1), tag(2)];
    expect(
      selectAgentTags(tags, { query: 'anything', pinnedIds: new Set() }),
    ).toMatchObject({
      omitted: 0,
      tags: [{ id: 'tag-1' }, { id: 'tag-2' }],
    });
  });

  it('keeps screen tags and the best matches of a large project, within the limit', () => {
    const tags = Array.from({ length: 1000 }, (_, index) => tag(index));
    tags[500] = tag(500, { name: 'Bom_Nuoc_Status' });
    tags[700] = tag(700, {
      config: { categoryName: 'Trạng thái bơm / động cơ' },
    });
    tags[900] = tag(900, { name: 'Ap_Suat_Dau_Vao', unit: 'bar' });

    const result = selectAgentTags(tags, {
      query: 'Màn hình giám sát bơm nước và áp suất',
      pinnedIds: new Set(['tag-42']),
      limit: 3,
    });

    expect(result.omitted).toBe(997);
    // Screen tags come first, then name matches over group matches; output keeps project order.
    expect(result.tags.map((item) => item.id)).toEqual([
      'tag-42',
      'tag-500',
      'tag-900',
    ]);
  });

  it('falls back to the first tags when the request names none', () => {
    const tags = Array.from({ length: 10 }, (_, index) => tag(index));
    const result = selectAgentTags(tags, {
      query: 'căn giữa bố cục',
      pinnedIds: new Set(),
      limit: 4,
    });
    expect(result.tags.map((item) => item.id)).toEqual([
      'tag-0',
      'tag-1',
      'tag-2',
      'tag-3',
    ]);
    expect(result.omitted).toBe(6);
  });

  it('collects tags bound or written by the screen widgets', () => {
    expect(
      screenTagIds([
        {
          bindings: [{ tagId: 'a' }],
          actions: [{ action: 'WRITE_TAG', target: 'b' }],
        },
        { actions: [{ action: 'NAVIGATE', target: 'screen-1' }] },
      ]),
    ).toEqual(new Set(['a', 'b']));
  });
});
