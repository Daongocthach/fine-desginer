import {
  WIDGET_PURPOSES,
  normalizeWidgetConfig,
  widgetConfigKeys,
} from './widget-config';
import { PALETTE_WIDGET_TYPES } from './agent-tool-data';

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
