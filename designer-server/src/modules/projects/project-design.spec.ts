import { normalizeHmiTheme } from './project-design';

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
});
