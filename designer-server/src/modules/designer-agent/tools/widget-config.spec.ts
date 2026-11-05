import {
  WIDGET_PURPOSES,
  WIDGET_CONFIG_KEYS,
  FRAME_KEYS,
  compactWidgetConfig,
  normalizeWidgetConfig,
  widgetConfigKeys,
} from './widget-config';
import { PALETTE_WIDGET_TYPES } from './agent-tool-data';
import { runTool } from './agent-tools';
import { workspace, fakePrisma } from './testing/agent-fixtures';

describe('widget config vocabulary', () => {
  it('maps CSS-like keys and values to the keys the renderers read', () => {
    expect(
      normalizeWidgetConfig('PANEL', {
        backgroundColor: '#ffffff',
        borderRadius: '12px',
        boxShadow: '0 1px 2px #0001',
        title: 'Production Line',
      }),
    ).toEqual({
      config: {
        background: '#ffffff',
        radius: 12,
        shadowSize: 'sm',
        title: 'Production Line',
      },
      renamed: [
        'backgroundColor→background',
        'borderRadius→radius',
        'boxShadow→shadowSize',
      ],
    });
  });

  it('uses the text color key of each type and numeric font weights', () => {
    expect(
      normalizeWidgetConfig('BUTTON', { color: '#fff', fontWeight: 'bold' })
        .config,
    ).toEqual({ textColor: '#fff', fontWeight: 700 });
    expect(
      normalizeWidgetConfig('TEXT', {
        textColor: '#0f172a',
        textAlign: 'center',
        fontWeight: '600',
      }).config,
    ).toEqual({ color: '#0f172a', align: 'center', fontWeight: 600 });
    expect(
      normalizeWidgetConfig('NUMERIC_VALUE', { color: '#111' }).config,
    ).toEqual({ color: '#111' });
  });

  it('turns tile icon keys into lucide names on buttons only', () => {
    expect(
      normalizeWidgetConfig('NAVIGATION_BUTTON', { icon: 'energy' }),
    ).toEqual({ config: { icon: 'zap' }, renamed: ['icon energy→zap'] });
    expect(
      normalizeWidgetConfig('NUMERIC_VALUE', { icon: 'energy' }).config,
    ).toEqual({ icon: 'energy' });
    expect(normalizeWidgetConfig('BUTTON', { icon: 'play' }).config).toEqual({
      icon: 'play',
    });
  });

  it('keeps an explicit canonical key over its alias', () => {
    expect(
      normalizeWidgetConfig('PANEL', {
        background: '#fff',
        backgroundColor: '#000',
      }).config,
    ).toEqual({ background: '#fff' });
  });

  it('turns the CSS border shorthand into frame keys', () => {
    expect(normalizeWidgetConfig('PANEL', { border: 'none' }).config).toEqual({
      borderWidth: 0,
    });
    expect(
      normalizeWidgetConfig('PANEL', { border: '2px dashed #E2E8F0' }).config,
    ).toEqual({
      borderWidth: 2,
      borderStyle: 'dashed',
      borderColor: '#e2e8f0',
    });
    expect(
      normalizeWidgetConfig('PANEL', {
        border: '1px solid #fff',
        borderWidth: 0,
      }).config,
    ).toEqual({ borderWidth: 0, borderStyle: 'solid', borderColor: '#fff' });
  });

  it('lists documented keys with the shared frame keys', () => {
    expect(widgetConfigKeys('numeric_value')).toEqual(
      expect.arrayContaining(['trend', 'icon', 'background', 'radius']),
    );
    expect(widgetConfigKeys('GROUP')).toEqual(widgetConfigKeys('PANEL'));
    expect(widgetConfigKeys('UNKNOWN')).toBeUndefined();
  });

  it('says what every palette widget type is for', () => {
    const missing = [...PALETTE_WIDGET_TYPES].filter(
      (type) => !WIDGET_PURPOSES[type],
    );
    expect(missing).toEqual([]);
  });
});

describe('typed widget catalog normalization', () => {
  it('documents every palette type with typed definitions and unsupported notes', () => {
    for (const type of PALETTE_WIDGET_TYPES) {
      const catalog = WIDGET_CONFIG_KEYS[type];
      expect(catalog).toBeDefined();
      expect(Array.isArray(catalog.unsupported)).toBe(true);
      for (const definition of Object.values({
        ...catalog.keys,
        ...FRAME_KEYS,
      })) {
        expect(definition.meaning.length).toBeGreaterThan(0);
        expect(definition).toHaveProperty('default');
        if (definition.type === 'enum')
          expect(definition.values?.length).toBeGreaterThan(0);
      }
    }
  });

  it('drops unsupported keys with actionable warnings after applying aliases', () => {
    const result = normalizeWidgetConfig('TEXT', {
      text: 'READY',
      textTransform: 'uppercase',
      textColor: '#fff',
      borderRadius: '4px',
    });
    expect(result.config).toEqual({ text: 'READY', color: '#fff', radius: 4 });
    expect(result.warnings).toEqual([
      expect.stringContaining('Ignored key textTransform'),
    ]);
    expect(result.warnings![0]).toContain('literal uppercase text');
    expect(result.renamed).toEqual(expect.arrayContaining(result.warnings!));
  });

  it('accepts newly documented shape, image, text and frame properties', () => {
    for (const [type, config] of Object.entries({
      RECTANGLE: {
        fillLevel: 45,
        fillLevelColor: '#00f',
        fillDirection: 'right',
      },
      IMAGE: {
        src: '/logo.png',
        objectPosition: 'top',
        objectFit: 'cover',
        alt: 'Logo',
      },
      TEXT: {
        wrap: false,
        textOverflow: 'ellipsis',
        letterSpacing: 1,
        underline: true,
      },
      BUTTON: {
        icon: 'play',
        iconPosition: 'right',
        radius: 8,
        flipX: true,
        overflow: 'visible',
        background: 'linear-gradient(red, blue)',
      },
      PANEL: {
        autoLayout: { mode: 'grid', columns: ['1fr'] },
        layoutItem: { width: 'fill' },
      },
    })) {
      expect(normalizeWidgetConfig(type, config).config).toEqual(config);
      expect(normalizeWidgetConfig(type, config).warnings).toBeUndefined();
    }
  });

  it('keeps unknown custom widget configs unchanged', () => {
    expect(normalizeWidgetConfig('CUSTOM', { customKey: 1 })).toEqual({
      config: { customKey: 1 },
      renamed: [],
    });
  });

  it('shows enum values compactly and omits shared frame keys', () => {
    expect(compactWidgetConfig('IMAGE')).toContain(
      'objectFit:enum=contain|cover|fill|none',
    );
    expect(compactWidgetConfig('IMAGE')).not.toContain(
      'background:css-background',
    );
  });
});

describe('widget config warnings in tool results', () => {
  it('tells the model which key was ignored and the supported alternative', async () => {
    const { tools, draft } = workspace([], fakePrisma([]));
    const result = await runTool(
      'add_widgets',
      {
        widgets: [
          {
            type: 'TEXT',
            name: 'Status',
            config: { text: 'READY', textTransform: 'uppercase' },
          },
        ],
      },
      tools,
    );
    expect(result).toEqual(
      expect.objectContaining({
        configKeysFixed: [expect.stringContaining('Ignored key textTransform')],
      }),
    );
    expect(draft.widgets[0].config).not.toHaveProperty('textTransform');
    expect(draft.widgets[0].config).toHaveProperty('text', 'READY');
  });

  it('maps fontColor on input fields to their renderer textColor', () => {
    expect(
      normalizeWidgetConfig('INPUT', { fontColor: '#fff' }).config,
    ).toEqual({ textColor: '#fff' });
  });
});
