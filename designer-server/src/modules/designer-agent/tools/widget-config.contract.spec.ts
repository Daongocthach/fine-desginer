import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FRAME_KEYS, WIDGET_CONFIG_KEYS } from './widget-config';

const repoRoot = resolve(__dirname, '../../../../..');
const web = 'designer-web/src/features/widgets/';
const rendererSources: Record<string, string[]> = {
  TEXT: ['components/TextWidget.tsx', 'utils/text-style.utils.ts'],
  RECTANGLE: ['components/ShapeWidget.tsx'],
  IMAGE: ['components/ImageWidget.tsx'],
  INPUT: [
    'components/controls/InputWidget.tsx',
    'components/controls/NumericInput.tsx',
    'hooks/useNumericInput.ts',
    'utils/control-widgets.utils.ts',
    'utils/widget-values.utils.ts',
  ],
  CHECKBOX: [
    'components/controls/CheckboxWidget.tsx',
    'components/controls/CheckboxGroupWidget.tsx',
    'utils/control-widgets.utils.ts',
  ],
  BUTTON: ['components/ButtonWidget.tsx', 'utils/widget-values.utils.ts'],
};

describe('widget config renderer contract', () => {
  it.each(Object.entries(rendererSources))(
    '%s catalog keys occur in its renderer or shared helpers',
    (type, files) => {
      const source = files
        .map((file) => readFileSync(resolve(repoRoot, web, file), 'utf8'))
        .join('\n');
      for (const name of Object.keys(WIDGET_CONFIG_KEYS[type].keys)) {
        expect({
          type,
          name,
          present: new RegExp(`\\bconfig\\.${name}\\b`).test(source),
        }).toEqual({ type, name, present: true });
      }
    },
  );

  it('documents frame keys actually consumed by WidgetRenderer', () => {
    const source =
      readFileSync(
        resolve(repoRoot, web, 'components/WidgetRenderer.tsx'),
        'utf8',
      ) +
      readFileSync(
        resolve(
          repoRoot,
          'designer-server/src/modules/designer-agent/tools/auto-layout-config.ts',
        ),
        'utf8',
      ).replaceAll('config?.', 'config.') +
      readFileSync(
        resolve(repoRoot, web, 'utils/widget-motion.utils.ts'),
        'utf8',
      ) +
      readFileSync(resolve(repoRoot, web, 'utils/frame-style.utils.ts'), 'utf8');
    for (const name of Object.keys(FRAME_KEYS))
      expect(source).toMatch(new RegExp(`\\bconfig\\.${name}\\b`));
  });

  it('omits keys that exist in a shared file but are ignored by a particular shape', () => {
    expect(WIDGET_CONFIG_KEYS.RECTANGLE.keys).not.toHaveProperty('strokeWidth');
    expect(WIDGET_CONFIG_KEYS.LINE.keys).not.toHaveProperty('fillLevel');
    expect(WIDGET_CONFIG_KEYS.CHECKBOX.keys).not.toHaveProperty('fontSize');
  });
});
