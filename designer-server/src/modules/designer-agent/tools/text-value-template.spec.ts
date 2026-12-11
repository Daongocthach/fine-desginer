import { runTool } from './agent-tools';
import { fakePrisma, tag, workspace } from './testing/agent-fixtures';
import { setTemplateDecimals, textValueTemplate } from './text-value-template';

const TEMP = '10000000-0000-4000-8000-000000000101';

const text = (id: string, name: string, config: Record<string, unknown> = {}) => ({
  id,
  name,
  type: 'TEXT',
  position: { x: 0, y: 0, width: 80, height: 30, zIndex: 1 },
  config,
  bindings: [],
});

describe('TEXT decimals (fixed filter)', () => {
  it('adds fixed to a plain reading, not to a value table', () => {
    expect(textValueTemplate(TEMP, undefined, undefined, undefined, 0).source).toBe(
      '{{value | fixed:0 | fallback:"--"}}',
    );
    expect(
      textValueTemplate(TEMP, undefined, [{ value: 1, result: 'AA' }], '--', 1).source,
    ).toBe('{{value | map:"1":"AA" | fallback:"--"}}');
    expect(textValueTemplate(TEMP, undefined, undefined, undefined, 11).source).toBe(
      '{{value | fallback:"--"}}',
    );
  });

  it('sets fixed in every number placeholder and keeps the rest', () => {
    expect(setTemplateDecimals('{{c_mc1_t01 | fallback:"--"}}', 0)).toBe(
      '{{c_mc1_t01 | fixed:0 | fallback:"--"}}',
    );
    expect(setTemplateDecimals('{{a|fallback:"--"|fixed:2}} / {{b}} °C', 1)).toBe(
      '{{a | fixed:1 | fallback:"--"}} / {{b | fixed:1}} °C',
    );
    expect(setTemplateDecimals('{{a | fixed:2 | fallback:"x"}}', null)).toBe(
      '{{a | fallback:"x"}}',
    );
    // Words, escapes, quoted pipes and unclosed placeholders are left alone.
    const words = '{{s | map:"1":"A|B" | fallback:"--"}} {{r | bool:"On":"Off"}}';
    expect(setTemplateDecimals(words, 0)).toBe(words);
    expect(setTemplateDecimals('\\{{raw}} {{v | fallback:"}} |"}}', 0)).toBe(
      '\\{{raw}} {{v | fixed:0 | fallback:"}} |"}}',
    );
    expect(setTemplateDecimals('{{v | fallback:"--"\n}}', 0)).toBe('{{v | fallback:"--"\n}}');
  });

  it('bind_tags writes decimals into the TEXT template and refuses misuse', async () => {
    const { draft, tools } = workspace(
      [text('t', 'Temp'), text('s', 'State')],
      fakePrisma([tag(TEMP, 'C_MC1_T01', 'Float', '°C')]),
    );
    await runTool(
      'bind_tags',
      { bindings: [{ widgetId: 'Temp', property: 'text', tag: TEMP, decimals: 0 }] },
      tools,
    );
    expect(draft.widget('t').config?.textTemplate).toMatchObject({
      source: '{{value | fixed:0 | fallback:"--"}}',
      variables: [{ alias: 'value', tagId: TEMP }],
    });
    await expect(
      runTool(
        'bind_tags',
        {
          bindings: [
            { widgetId: 'State', property: 'text', tag: TEMP, decimals: 1, rules: [{ value: 1, result: 'A' }] },
          ],
        },
        tools,
      ),
    ).rejects.toThrow('không đi cùng "rules"');
    await expect(
      runTool(
        'bind_tags',
        { bindings: [{ widgetId: 'State', property: 'text', tag: TEMP, decimals: 1.5 }] },
        tools,
      ),
    ).rejects.toThrow('số nguyên từ 0 đến 10');
  });

  it('update_widgets decimals rewrites fixed in an existing template', async () => {
    const template = {
      version: 1,
      source: '{{c_mc1_t01 | fallback:"--"}}',
      variables: [{ alias: 'c_mc1_t01', tagId: TEMP }],
    };
    const { draft, tools } = workspace(
      [text('t', 'T01', { textTemplate: template })],
      fakePrisma([tag(TEMP, 'C_MC1_T01', 'Float', '°C')]),
    );
    await runTool('update_widgets', { updates: [{ id: 'T01', config: { decimals: 0 } }] }, tools);
    expect(draft.widget('t').config?.textTemplate).toEqual({
      ...template,
      source: '{{c_mc1_t01 | fixed:0 | fallback:"--"}}',
    });
    await runTool('update_widgets', { updates: [{ id: 'T01', config: { decimals: null } }] }, tools);
    expect((draft.widget('t').config?.textTemplate as { source: string }).source).toBe(
      '{{c_mc1_t01 | fallback:"--"}}',
    );
  });
});
