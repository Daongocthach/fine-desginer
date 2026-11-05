import { correctFrames, expandSidebarButtons } from './frames';
import type { Extraction } from '../../src/modules/designer-agent/web-import/types';
import type { ScreenDesignWidgetDto } from '../../src/modules/screens/dto/save-screen-design.dto';
const fixture = (style: Record<string, string>, role = 'box') => {
  const data = { elements: [{ role, style }] } as unknown as Extraction;
  const widgets = [
    {
      type: 'RECTANGLE',
      name: 'row',
      position: { x: 10, y: 20, width: 200, height: 40 },
      config: { borderWidth: 1 },
    },
  ] as ScreenDesignWidgetDto[];
  return correctFrames(data, widgets);
};
describe('SCADA frame mapping', () => {
  it('removes native default outlines on borderless controls', () => {
    expect(fixture({ borderTopWidth: '0px' })[0].config).toMatchObject({
      borderWidth: 0,
      borderColor: 'transparent',
      radius: 0,
    });
  });
  it('uses measured left and bottom strips and clears asymmetric corners', () => {
    const result = fixture({
      borderLeftWidth: '4px',
      borderLeftColor: '#f60',
      borderLeftStyle: 'solid',
      borderBottomWidth: '1px',
      borderBottomColor: '#aaa',
      borderBottomStyle: 'solid',
      borderTopLeftRadius: '8px',
      opacity: '.44',
    });
    expect(result).toHaveLength(3);
    expect(result[0].config).toMatchObject({
      borderWidth: 0,
      radius: 0,
      opacity: 0.44,
    });
    expect(result[1].position).toEqual({ x: 10, y: 59, width: 200, height: 1 });
    expect(result[2].position).toEqual({ x: 10, y: 20, width: 4, height: 40 });
  });
  it('retains uniform visible borders and max radius when all corners round', () => {
    const style: Record<string, string> = {};
    for (const side of ['Top', 'Right', 'Bottom', 'Left'])
      Object.assign(style, {
        ['border' + side + 'Width']: '2px',
        ['border' + side + 'Color']: '#aaa',
        ['border' + side + 'Style']: 'solid',
      });
    for (const corner of ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'])
      style['border' + corner + 'Radius'] = '8px';
    expect(fixture(style)[0].config).toMatchObject({
      borderWidth: 2,
      borderColor: '#aaa',
      radius: 8,
    });
    style.borderTopStyle = 'none';
    expect(fixture(style)).toHaveLength(4);
  });
  it('maps sharp inset accents from measured shadow color and width', () => {
    const result = fixture({
      boxShadow: 'rgb(243, 106, 47) 4px 0px 0px 0px inset',
    });
    expect(result).toHaveLength(2);
    expect(result[1].position).toEqual({ x: 10, y: 20, width: 4, height: 40 });
    expect(result[1].config).toMatchObject({
      fill: 'rgb(243, 106, 47)',
      borderWidth: 0,
    });
    expect(
      fixture({ boxShadow: 'rgb(0, 0, 0) 4px 0px 6px 0px inset' }),
    ).toHaveLength(1);
  });
  it('preserves text opacity and avoids double-applying screenshot opacity', () => {
    expect(fixture({ opacity: '.44' }, 'text')[0].config?.opacity).toBe(0.44);
    expect(fixture({ opacity: '.44' }, 'image')[0].config).not.toHaveProperty(
      'opacity',
    );
  });
  it('expands sidebar buttons while retaining normal controls elsewhere', () => {
    const source =
      "push('button',r,el.innerText || el.value || '',{icon}); return;";
    expect(expandSidebarButtons(source)).toContain("el.closest('.sidebar')");
    expect(expandSidebarButtons(source)).toContain('else { ' + source);
  });
});
