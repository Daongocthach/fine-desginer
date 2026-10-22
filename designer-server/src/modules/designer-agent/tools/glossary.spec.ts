import { runTool } from './agent-tools';
import { glossaryKey, planTranslation } from './glossary';
import { fakePrisma, workspace } from './testing/agent-fixtures';

const text = (id: string, name: string, config: Record<string, unknown>) => ({
  id,
  name,
  type: 'TEXT',
  position: { x: 0, y: 0, width: 100, height: 40, rotation: 0, zIndex: 0 },
  visible: true,
  locked: false,
  config,
  bindings: [],
  actions: [],
});

function setup(
  widgets: ReturnType<typeof text>[],
  glossary: { key: string; texts: Record<string, string> }[],
  selection: string[] = [],
) {
  const prisma = Object.assign(fakePrisma([]), {
    projectLanguage: {
      findMany: async () => [
        { locale: 'vi', isDefault: true },
        { locale: 'en', isDefault: false },
        { locale: 'zh', isDefault: false },
      ],
    },
    projectGlossaryTerm: { findMany: async () => glossary },
  });
  const result = workspace(widgets, prisma, selection);
  const translate = jest.fn(
    async (items: { key: string; source: string }[], locale: string) =>
      new Map(
        items
          .filter((item) => item.source !== 'Lỗi')
          .map((item) => [item.key, `${locale}:${item.source}`]),
      ),
  );
  result.tools.translate = translate;
  result.tools.explicitTags = true;
  return { ...result, translate };
}

describe('screen translation through the glossary', () => {
  it('makes readable unique keys', () => {
    expect(glossaryKey('Bắt đầu', new Set())).toBe('bat_dau');
    expect(glossaryKey('Bắt đầu', new Set(['bat_dau']))).toBe('bat_dau_2');
    expect(glossaryKey('2 bơm', new Set())).toBe('t_2_bom');
    expect(glossaryKey('!!!', new Set())).toBe('text');
  });

  it('reuses terms, adds new keys, fills missing languages and leaves the rest', async () => {
    const { draft, tools, translate } = setup(
      [
        text('a', 'Tiêu đề', { text: 'Khởi động' }),
        text('b', 'Nút', { text: 'Lịch sử', unit: 'rpm' }),
        text('c', 'Lặp', { text: 'lịch sử' }),
        text('d', 'Có tag', { text: 'Tốc độ {P101_Speed}' }),
        text('e', 'Token', { text: '{t.stop}' }),
        text('f', 'Số', { text: '12.5 %' }),
        text('g', 'Lỗi', { text: 'Lỗi' }),
      ],
      [
        { key: 'start', texts: { vi: 'Khởi động', en: 'Start' } },
        { key: 'stop', texts: { vi: 'Dừng', en: 'Stop', zh: '停止' } },
      ],
    );
    const result = (await runTool('translate_screen', {}, tools)) as Record<
      string,
      unknown
    >;
    expect(draft.widget('a').config?.text).toBe('{t.start}');
    expect(draft.widget('b').config).toEqual({
      text: '{t.lich_su}',
      unit: 'rpm',
    });
    expect(draft.widget('c').config?.text).toBe('{t.lich_su}');
    expect(draft.widget('d').config?.text).toBe('Tốc độ {P101_Speed}');
    expect(draft.widget('f').config?.text).toBe('12.5 %');
    expect(result).toMatchObject({
      locales: ['en', 'zh'],
      converted: 4,
      newKeys: 2,
      reusedKeys: 1,
      untranslated: 2,
      skipped: 1,
    });
    // One call per language, each with only the keys that lack it.
    expect(
      translate.mock.calls.map(([items, locale]) => [
        locale,
        items.map((item) => item.key),
      ]),
    ).toEqual([
      ['en', ['lich_su', 'loi']],
      ['zh', ['start', 'lich_su', 'loi']],
    ]);
    expect(draft.glossaryOperations).toEqual([
      {
        key: 'lich_su',
        texts: { vi: 'Lịch sử', en: 'en:Lịch sử', zh: 'zh:Lịch sử' },
        isNew: true,
      },
      { key: 'loi', texts: { vi: 'Lỗi' }, isNew: true },
      { key: 'start', texts: { zh: 'zh:Khởi động' }, isNew: false },
    ]);
  });

  it('translates only the selection and refuses languages the project lacks', async () => {
    const { draft, tools } = setup(
      [text('a', 'A', { text: 'Bơm' }), text('b', 'B', { text: 'Van' })],
      [],
      ['b'],
    );
    await expect(
      runTool('translate_screen', { locales: ['ja'] }, tools),
    ).rejects.toThrow('chưa có ngôn ngữ ja');
    await runTool('translate_screen', { locales: ['EN'] }, tools);
    expect(draft.widget('a').config?.text).toBe('Bơm');
    expect(draft.widget('b').config?.text).toBe('{t.van}');
    expect(draft.glossaryOperations).toEqual([
      { key: 'van', texts: { vi: 'Van', en: 'en:Van' }, isNew: true },
    ]);
  });

  it('stops at the new-key limit and reports the remaining texts', () => {
    const plan = planTranslation({
      widgets: ['Một', 'Hai', 'Ba'].map((value, index) =>
        text(String(index), value, { text: value }),
      ),
      terms: [],
      defaultLocale: 'vi',
      targetLocales: ['en'],
      maxNewTerms: 2,
    });
    expect([...plan.newTerms.keys()]).toEqual(['mot', 'hai']);
    expect(plan.remaining).toBe(1);
  });
});
