import type { Page } from 'playwright-core';
import { correctTextRange, links } from './capture';
describe('SCADA navigation overlays', () => {
  it('resolves supported routes, Sign Out and programmatic back buttons only', async () => {
    const base = {
      x: 16,
      y: 90,
      width: 220,
      height: 44,
      disabled: false,
      cls: '',
      href: null,
      text: '',
    };
    const page = {
      evaluate: jest.fn().mockResolvedValue([
        { ...base, href: '/projects/sandcore/set-1' },
        { ...base, text: 'Workshop 9' },
        { ...base, text: 'Sign Out' },
        { ...base, cls: 'sandcore-back-button' },
        { ...base, href: '/security' },
        { ...base, text: 'Workshop 8' },
        { ...base, href: '/projects/sandcore/set-1', disabled: true },
        { ...base, href: '/projects/sandcore/set-1', width: 0 },
      ]),
    } as unknown as Page;
    const widgets = await links(
      page,
      '.sidebar',
      new Map([
        ['/projects/sandcore/set-1', 'set-id'],
        ['/workshops/workshop-9', 'workshop-id'],
        ['/login', 'login-id'],
        ['/projects/sandcore', 'overview-id'],
      ]),
    );
    expect(widgets.map((w) => w.actions[0].target)).toEqual([
      'set-id',
      'workshop-id',
      'login-id',
      'overview-id',
    ]);
    expect(widgets[0].position).toEqual({
      x: 16,
      y: 90,
      width: 220,
      height: 44,
    });
    expect(widgets.every((w) => w.config.fill === 'transparent')).toBe(true);
  });
});

describe('SCADA text line origin', () => {
  it('centers a single range in its CSS line box and preserves multiline text', () => {
    const item = { role: 'text' as const, index: 0, name: 'value', text: '202.1', rect: { x: 10, y: 20, width: 150, height: 56 }, style: { lineHeight: '48px' } };
    correctTextRange(item);
    expect(item.rect).toEqual({ x: 10, y: 24, width: 150, height: 48 });
    item.rect.height = 100;
    correctTextRange(item);
    expect(item.rect.height).toBe(100);
  });
});
