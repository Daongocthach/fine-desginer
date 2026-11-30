import { normalizeHmiTheme, normalizeWidgetStyles } from './project-design';

describe('project widget design', () => {
  it('keeps known theme keys and drops the rest', () => {
    expect(
      normalizeHmiTheme({
        fontFamily: ' Roboto ',
        radius: 4,
        light: { accent: '#ff0000', bogus: '#000', text: '' },
        dark: 'nope',
        extra: 1,
      }),
    ).toEqual({
      fontFamily: 'Roboto',
      radius: 4,
      light: { accent: '#ff0000' },
    });
  });

  it('returns null for an empty or invalid theme', () => {
    expect(normalizeHmiTheme({ radius: 500, light: {} })).toBeNull();
    expect(normalizeHmiTheme('x')).toBeNull();
  });

  it('keeps well-formed styles with unique ids and an upper-case type', () => {
    expect(
      normalizeWidgetStyles([
        {
          id: 's1',
          name: 'Primary',
          type: 'button',
          config: { background: '#000' },
        },
        { id: 's1', name: 'Dup', type: 'BUTTON', config: {} },
        { id: 's2', name: '', type: 'TEXT', config: {} },
        { id: 's3', name: 'No config', type: 'TEXT' },
        'junk',
      ]),
    ).toEqual([
      {
        id: 's1',
        name: 'Primary',
        type: 'BUTTON',
        config: { background: '#000' },
      },
    ]);
    expect(normalizeWidgetStyles(null)).toEqual([]);
  });
});
