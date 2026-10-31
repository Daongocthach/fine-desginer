import { runTool } from './agent-tools';
import { fakePrisma, workspace } from './testing/agent-fixtures';

const widget = (
  id: string,
  config: Record<string, unknown>,
  parentWidgetId?: string,
) => ({
  id,
  name: id,
  type: 'PANEL',
  position: { x: 0, y: 0, width: 100, height: 60, rotation: 0, zIndex: 0 },
  visible: true,
  locked: false,
  config,
  bindings: [],
  actions: [],
  ...(parentWidgetId ? { parentWidgetId } : {}),
});

describe('recolor_screen', () => {
  it('lists the colors in use, most used first', async () => {
    const { tools } = workspace(
      [
        widget('a', { background: '#FFFFFF', borderColor: '#e2e8f0' }),
        widget('b', { background: '#fff' }),
      ],
      fakePrisma([]),
    );
    const result = (await runTool('recolor_screen', { map: {} }, tools)) as {
      colors: { color: string; uses: number }[];
    };
    expect(result.colors[0]).toEqual({ color: '#ffffff', uses: 2 });
    expect(result.colors).toContainEqual({ color: '#e2e8f0', uses: 1 });
  });

  it('replaces colors in every widget in one call, nested values and HTML too', async () => {
    const { draft, tools } = workspace(
      [
        widget('a', {
          background: '#FFFFFF',
          series: [{ color: '#2563eb' }],
          htmlSource:
            '<div style="color:#2563EB;border:1px solid #fff">x</div>',
        }),
        widget('b', { background: 'linear-gradient(#fff, #000)' }),
      ],
      fakePrisma([]),
    );
    const result = await runTool(
      'recolor_screen',
      { map: { '#ffffff': '#0f172a', '#2563eb': '#22c55e' } },
      tools,
    );
    // 5 config colors, plus the surface and accent defaults of both widgets.
    expect(result).toEqual({ replaced: 9, widgets: 2 });
    const theme = { surface: '#0f172a', accent: '#22c55e' };
    expect(draft.widgets[0].config).toEqual({
      background: '#0f172a',
      series: [{ color: '#22c55e' }],
      htmlSource: '<div style="color:#22c55e;border:1px solid #0f172a">x</div>',
      hmiTheme: theme,
    });
    expect(draft.widgets[1].config).toEqual({
      background: 'linear-gradient(#0f172a, #000)',
      hmiTheme: theme,
    });
  });

  it('limits the change to the chosen widgets and their children', async () => {
    const { draft, tools } = workspace(
      [
        widget('card', { background: '#ffffff' }),
        widget('child', { color: '#ffffff' }, 'card'),
        widget('other', { background: '#ffffff' }),
      ],
      fakePrisma([]),
    );
    await runTool(
      'recolor_screen',
      { map: { '#ffffff': '#000000' }, ids: ['card'] },
      tools,
    );
    expect(
      draft.widgets.map((item) => Object.values(item.config ?? {})[0]),
    ).toEqual(['#000000', '#000000', '#ffffff']);
  });

  it('turns the default text of widgets that set no color into the new color', async () => {
    const { draft, tools } = workspace(
      [
        widget('title', { text: 'Tiêu đề' }),
        {
          ...widget('label', { text: 'Nhãn', color: '#334155' }),
          type: 'TEXT',
        },
      ],
      fakePrisma([]),
    );
    const result = (await runTool('recolor_screen', { map: {} }, tools)) as {
      themeDefaults: Record<string, string>;
    };
    expect(result.themeDefaults.text).toBe('#0f172a');
    await runTool(
      'recolor_screen',
      { map: { '#0f172a': '#e2e8f0', '#334155': '#f8fafc' } },
      tools,
    );
    expect(draft.widgets[0].config).toEqual({
      text: 'Tiêu đề',
      hmiTheme: { text: '#e2e8f0', textSecondary: '#f8fafc' },
    });
    // #f8fafc on a TEXT draws the theme text, so the theme text follows it.
    expect(draft.widgets[1].config).toEqual({
      text: 'Nhãn',
      color: '#f8fafc',
      hmiTheme: { text: '#f8fafc', textSecondary: '#f8fafc' },
    });
  });

  it('gives text colors their own map when a color is both text and fill', async () => {
    const { draft, tools } = workspace(
      [
        widget('panel', { background: '#0f172a', borderColor: '#334155' }),
        {
          ...widget('title', { text: 'Tiêu đề', color: '#0f172a' }),
          type: 'TEXT',
        },
      ],
      fakePrisma([]),
    );
    const listed = (await runTool('recolor_screen', { map: {} }, tools)) as {
      textColors: { color: string; uses: number }[];
      colors: { color: string; uses: number }[];
    };
    expect(listed.textColors).toEqual([{ color: '#0f172a', uses: 1 }]);
    expect(listed.colors.map((item) => item.color)).toEqual([
      '#0f172a',
      '#334155',
    ]);
    await runTool(
      'recolor_screen',
      {
        map: { '#0f172a': '#1e293b', '#334155': '#475569' },
        textMap: { '#0f172a': '#f8fafc', '#334155': '#cbd5e1' },
      },
      tools,
    );
    expect(draft.widgets[0].config).toMatchObject({
      background: '#1e293b',
      borderColor: '#475569',
      hmiTheme: { text: '#f8fafc', textSecondary: '#cbd5e1' },
    });
    expect(draft.widgets[1].config).toMatchObject({
      color: '#f8fafc',
      hmiTheme: { text: '#f8fafc', textSecondary: '#cbd5e1' },
    });
  });

  it('keeps a theme set earlier and maps it again', async () => {
    const { draft, tools } = workspace(
      [widget('a', { hmiTheme: { text: '#e2e8f0' } })],
      fakePrisma([]),
    );
    await runTool('recolor_screen', { map: { '#e2e8f0': '#0f172a' } }, tools);
    // Back to the default text; borderSubtle default #e2e8f0 now draws #0f172a.
    expect(draft.widgets[0].config).toEqual({
      hmiTheme: { borderSubtle: '#0f172a' },
    });
  });

  it('rejects colors that are not hex', async () => {
    const { tools } = workspace([], fakePrisma([]));
    await expect(
      runTool('recolor_screen', { map: { red: '#000000' } }, tools),
    ).rejects.toThrow('mã màu hex');
  });
});
