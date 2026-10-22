import { runTool } from './agent-tools';
import { HTML_DESIGN_EXAMPLE } from './html-design';
import { fakePrisma, workspace } from './testing/agent-fixtures';

describe('HTML-first agent design', () => {
  function setup() {
    const prisma = fakePrisma([]);
    const all = prisma.widgetDefinition.findMany;
    prisma.widgetDefinition.findMany = async () => [
      ...(await all()),
      {
        type: 'HTML',
        name: 'HTML',
        category: 'BASIC',
        description: null,
        defaultWidth: 800,
        defaultHeight: 480,
        defaultConfig: {},
        propertySchema: { bindable: [] },
      },
    ];
    const result = workspace([], prisma);
    result.tools.explicitTags = true;
    return result;
  }

  it('provides a starter that can be added and edited without creating tags', async () => {
    const { draft, tools } = setup();
    const guide = await runTool('get_html_design_guide', {}, tools);
    expect(guide).toHaveProperty('example', HTML_DESIGN_EXAMPLE);
    await runTool('add_widgets', { widgets: [HTML_DESIGN_EXAMPLE] }, tools);
    expect(draft.widgets).toHaveLength(1);
    const widget = draft.widgets[0];
    expect(widget.type).toBe('HTML');
    expect(widget.config).toMatchObject(HTML_DESIGN_EXAMPLE.config);
    expect(widget.bindings ?? []).toEqual([]);
    expect(widget.actions ?? []).toEqual([]);
    await runTool(
      'update_widgets',
      {
        updates: [
          { id: widget.id, config: { htmlSource: '<h1>Updated</h1>' } },
        ],
      },
      tools,
    );
    expect(draft.widgets).toHaveLength(1);
    expect(draft.widgets[0].id).toBe(widget.id);
    expect(draft.widgets[0].config).toMatchObject({
      htmlSource: '<h1>Updated</h1>',
      htmlFileName: 'overview.html',
    });
  });

  it('rejects HTML when the active catalog does not support it', async () => {
    const prisma = fakePrisma([]);
    const all = prisma.widgetDefinition.findMany;
    prisma.widgetDefinition.findMany = async () =>
      (await all()).filter((item) => item.type !== 'HTML');
    const { tools, draft } = workspace([], prisma);
    await expect(
      runTool('add_widgets', { widgets: [HTML_DESIGN_EXAMPLE] }, tools),
    ).rejects.toThrow('không có loại HTML');
    expect(draft.widgets).toHaveLength(0);
  });
});
