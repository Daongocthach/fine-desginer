import { assertPopupScreenConfig } from './popup-screen-config';

describe('screen.config.popup', () => {
  it.each([
    {},
    { title: 'Faceplate', closeOnBackdrop: false, position: 'center' },
    { backdropColor: 'rgba(0, 0, 0, 0.5)', position: { x: -10, y: 20.5 } },
    { backdropColor: 'transparent' },
    { backdropColor: '#1234' },
    { backdropColor: 'oklch(50% 0.2 120 / 50%)' },
  ])('accepts %p', (popup) => {
    expect(() => assertPopupScreenConfig({ popup })).not.toThrow();
  });
  it.each([
    null,
    [],
    'popup',
    { title: 'x'.repeat(201) },
    { title: 3 },
    { closeOnBackdrop: 'false' },
    { backdropColor: 'definitely-not-a-color' },
    { backdropColor: 'url(https://example.com)' },
    { position: 'left' },
    { position: { x: 1 } },
    { position: { x: NaN, y: 2 } },
    { position: { x: 0, y: Infinity } },
    { position: { x: '0', y: 0 } },
    { unknown: true },
  ])('rejects %p', (popup) => {
    expect(() => assertPopupScreenConfig({ popup })).toThrow();
  });
});
