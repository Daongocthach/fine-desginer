import { READ_TOOLS } from './read-tools';
import { fakePrisma, workspace } from './testing/agent-fixtures';
import { FRAME_KEYS, WIDGET_CONFIG_KEYS } from './widget-config';

const context = () => workspace([], fakePrisma([])).tools;

describe('widget catalog read tools', () => {
  it('returns compact type keys and shared frame keys once', async () => {
    const result = await READ_TOOLS.find(
      (tool) => tool.name === 'get_widget_catalog',
    )!.run({}, context());
    expect(result).toEqual(
      expect.objectContaining({
        frameKeys: expect.arrayContaining([
          'background:css-background',
          'flipX:boolean',
        ]),
        widgets: expect.arrayContaining([
          expect.objectContaining({
            type: 'TEXT',
            configKeys: expect.arrayContaining([
              'fontSize:number',
              'align:enum=left|center|right',
            ]),
          }),
        ]),
      }),
    );
    const widgets = (result as { widgets: { configKeys: string[] }[] }).widgets;
    expect(
      widgets.every(
        (widget) => !widget.configKeys.includes('background:css-background'),
      ),
    ).toBe(true);
  });

  it('returns full types, defaults, meanings, unsupported notes and shared frame definitions', async () => {
    const result = await READ_TOOLS.find(
      (tool) => tool.name === 'inspect_widget_type',
    )!.run({ type: 'TEXT' }, context());
    expect(result).toEqual(
      expect.objectContaining({
        configCatalog: WIDGET_CONFIG_KEYS.TEXT,
        frameKeys: FRAME_KEYS,
      }),
    );
  });
});
