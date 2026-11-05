import { mapExtraction } from './mapping';
import { parseImportArgs } from './tool';
import type { ExtractedElement, Extraction } from './types';
const style = {
  backgroundColor: 'rgb(255, 255, 255)',
  backgroundImage: 'none',
  borderTopWidth: '2px',
  borderTopColor: '#ddd',
  borderTopLeftRadius: '8px',
  fontSize: '20px',
  fontWeight: '600',
  fontFamily: 'Inter',
  color: '#123456',
  lineHeight: '30px',
  letterSpacing: '2px',
  textAlign: 'left',
  paddingLeft: '12px',
  boxShadow: 'none',
};
const item = (
  role: ExtractedElement['role'],
  extra: Partial<ExtractedElement> = {},
): ExtractedElement => ({
  index: 0,
  role,
  name: 'login-title',
  text: 'Sign in',
  rect: { x: 110, y: 70, width: 200, height: 30 },
  style,
  ...extra,
});
const fixture = (elements: ExtractedElement[]): Extraction => ({
  root: { x: 100, y: 50, width: 400, height: 300 },
  elements,
  notes: [],
});
const screen = { x: 0, y: 0, width: 800, height: 600 };
describe('web import mapping fixtures', () => {
  it('centers geometry, keeps DOM order and creates unique camelCase names', () => {
    const result = mapExtraction(
      fixture([item('box'), item('text')]),
      screen,
      {},
      ['loginTitle'],
    );
    expect(result.widgets.map((w) => w.name)).toEqual([
      'loginTitle2',
      'loginTitle3',
    ]);
    expect(result.widgets[0].position).toMatchObject({
      x: 210,
      y: 170,
      width: 200,
      height: 30,
    });
    expect(result.widgets[1].config).toMatchObject({
      fontFamily: 'Inter',
      fontSize: 20,
      fontWeight: 600,
      lineHeight: 1.5,
      letterSpacing: 2,
      verticalAlign: 'top',
      color: '#123456',
    });
    expect(result.counts).toEqual({ RECTANGLE: 1, TEXT: 1 });
  });
  it('scales fonts, borders and geometry together into a region', () => {
    const result = mapExtraction(
      fixture([item('input', { placeholder: 'Email', inputType: 'email' })]),
      screen,
      { fit: 'scale', region: { x: 10, y: 20, width: 200, height: 150 } },
    );
    expect(result.widgets[0].position).toMatchObject({
      x: 15,
      y: 30,
      width: 100,
      height: 15,
    });
    expect(result.widgets[0].config).toMatchObject({
      fontSize: 10,
      padding: 6,
      radius: 4,
      borderWidth: 1,
      placeholder: 'Email',
      inputType: 'text',
    });
  });
  it('uses gradients on frames and shadow blur presets', () => {
    const result = mapExtraction(
      fixture([
        item('box', {
          style: {
            ...style,
            backgroundImage: 'linear-gradient(red, blue)',
            boxShadow: 'rgba(0, 0, 0, 0.3) 0px 2px 16px 0px',
          },
        }),
      ]),
      screen,
      { fit: 'none' },
    );
    expect(result.widgets[0].config).toMatchObject({
      fill: 'transparent',
      background: 'linear-gradient(red, blue) rgb(255, 255, 255)',
      shadowSize: 'md',
      stroke: 'transparent',
    });
  });
  it('maps native controls, icons and persisted images and reports fidelity limits', () => {
    const result = mapExtraction(
      fixture([
        item('button', { icon: 'shield-check' }),
        item('checkbox', { checked: true }),
        item('select', { options: [{ label: 'A', value: 'a' }] }),
        item('input', { inputType: 'password' }),
        item('image', {
          assetUrl: '/uploads/projects/p/assets/a.webp',
          style: { ...style, objectFit: 'cover' },
        }),
      ]),
      screen,
      {},
    );
    expect(result.widgets.map((w) => w.type)).toEqual([
      'BUTTON',
      'CHECKBOX',
      'SELECT',
      'INPUT',
      'IMAGE',
    ]);
    expect(result.widgets[0].config).toMatchObject({
      icon: 'shield-check',
      text: 'Sign in',
    });
    expect(result.widgets[1].config).toMatchObject({
      value: true,
      label: 'Sign in',
    });
    expect(result.widgets[4].config).toMatchObject({
      src: '/uploads/projects/p/assets/a.webp',
      objectFit: 'cover',
    });
    expect(result.widgets[3].config).toMatchObject({
      inputType: 'password',
    });
    expect(result.notes.join(' ')).not.toContain('no password mode');
    expect(result.widgets[3].config).not.toHaveProperty('value');
  });
  it('requires persisted visuals and validates arguments', () => {
    expect(() => mapExtraction(fixture([item('image')]), screen, {})).toThrow(
      'no project asset',
    );
    for (const args of [
      {},
      { html: 'a', url: 'https://a' },
      { html: 'a', viewport: { width: -1, height: 100 } },
      { html: 'a', fit: 'bad' },
    ])
      expect(() => parseImportArgs(args, screen)).toThrow();
    expect(parseImportArgs({ html: '<p>Hello</p>' }, screen)).toMatchObject({
      selector: 'body',
      viewport: { width: 800, height: 600 },
    });
  });
});
