import { convertLegacyScreen } from '../../src/hmi-core';
import { countsOf, legacyWidgets, navigation, PAGES } from './model';
import { mapExtraction } from '../../src/modules/designer-agent/web-import/mapping';
describe('SCADA page seed', () => {
  it('lists all twelve content routes uniquely with the right masters', () => {
    expect(PAGES).toHaveLength(12);
    expect(new Set(PAGES.map((p) => p.route)).size).toBe(12);
    expect(PAGES.filter((p) => p.layout === 'Aluminium')).toHaveLength(6);
    expect(PAGES.filter((p) => p.layout === 'Sandcore')).toHaveLength(5);
  });
  it('retains absolute main-content coordinates without centering or scaling', () => {
    const mapped = mapExtraction(
      {
        root: { x: 252, y: 0, width: 1668, height: 1080 },
        notes: [],
        elements: [
          {
            index: 0,
            role: 'text',
            rect: { x: 282, y: 42, width: 220, height: 24 },
            name: 'title',
            text: 'Workshop 9',
            style: { fontSize: '20px', color: '#fff' },
          },
        ],
      },
      { x: 0, y: 0, width: 1920, height: 1080 },
      { fit: 'none', region: { x: 252, y: 0, width: 1668, height: 1080 } },
    );
    expect(mapped.widgets[0].position).toMatchObject({
      x: 282,
      y: 42,
      width: 220,
      height: 24,
    });
    expect(mapped.scale).toBe(1);
  });
  it('keeps native navigation actions through legacy conversion', () => {
    const target = '8cf5cc6f-39b5-473a-99bd-8f2b0cad9443';
    const widgets = legacyWidgets([
      {
        type: 'RECTANGLE',
        name: 'nav',
        position: { x: 16, y: 120, width: 220, height: 44 },
        config: { fill: 'transparent' },
        actions: [navigation(target)],
        bindings: [],
      },
    ]);
    const { document } = convertLegacyScreen(
      { id: '67aa3d74-5645-4943-8fe1-73b22aaac37a', width: 1920, height: 1080 },
      widgets,
    );
    expect(document.nodes[widgets[0].id].actions?.[0]).toMatchObject({
      type: 'navigate',
      event: 'click',
      target,
    });
    expect(countsOf(widgets)).toEqual({ RECTANGLE: 1 });
  });
});
