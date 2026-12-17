import { BadRequestException } from '@nestjs/common';
import { assertActionReferences, normalizeAction } from './widget-actions';

const TAG = 'e0000000-0000-4000-8000-000000000001';
const ALARM = 'a0000000-0000-4000-8000-000000000001';
const ALARM_2 = 'a0000000-0000-4000-8000-000000000002';

const widget = (input: Record<string, unknown>) =>
  normalizeAction(input, 'widget', 'Widget A');
const screen = (input: Record<string, unknown>) =>
  normalizeAction(input, 'screen', 'Handler 1');

describe('normalizeAction: press events', () => {
  it('accepts PRESS and RELEASE on widgets only', () => {
    for (const event of ['press', 'RELEASE'])
      expect(
        widget({
          event,
          action: 'WRITE_TAG',
          target: TAG,
          config: { mode: 'set', value: 1 },
        }).event,
      ).toBe(event.toUpperCase());
    expect(() => screen({ event: 'PRESS', action: 'CLOSE_POPUP' })).toThrow(
      BadRequestException,
    );
  });

  it('needs a WHILE_PRESSED interval of 100..10000 ms', () => {
    const base = {
      event: 'while-pressed',
      action: 'WRITE_TAG',
      target: TAG,
    };
    expect(
      widget({ ...base, config: { mode: 'increment', intervalMs: 250 } }),
    ).toMatchObject({ event: 'WHILE_PRESSED' });
    for (const intervalMs of [undefined, 99, 10_001, 150.5])
      expect(() =>
        widget({ ...base, config: { mode: 'increment', intervalMs } }),
      ).toThrow('WHILE_PRESSED needs config.intervalMs');
  });
});

describe('normalizeAction: KEY events', () => {
  const base = { event: 'key', action: 'CLICK' } as const;
  const keyAction = (key: unknown) =>
    widget({
      ...base,
      action: 'WRITE_TAG',
      target: TAG,
      config: { mode: 'set', value: 1, key },
    });

  it('accepts a key name or one printable character', () => {
    for (const key of [
      'Enter',
      'Escape',
      'Tab',
      'Delete',
      'Backspace',
      'F1',
      'F12',
      'a',
      '7',
      '/',
      ' ',
    ])
      expect(keyAction(key)).toMatchObject({ event: 'KEY', config: { key } });
    expect(keyAction('Enter').config.key).toBe('Enter');
  });

  it('needs config.key', () => {
    for (const key of [undefined, null, '', 42])
      expect(() => keyAction(key)).toThrow('KEY needs config.key');
  });

  it('refuses unknown keys, long keys and control characters', () => {
    for (const key of [
      'F13',
      'enter',
      'Ctrl+S',
      'ab',
      '\n',
      '\u0007',
      'Home',
      'ENTERENTERENTERENTERX',
    ])
      expect(() => keyAction(key)).toThrow(BadRequestException);
    expect(() => keyAction('x'.repeat(21))).toThrow('at most 20 characters');
  });

  it('refuses KEY on screens', () => {
    expect(() =>
      screen({
        event: 'KEY',
        action: 'CLOSE_POPUP',
        config: { key: 'Escape' },
      }),
    ).toThrow(BadRequestException);
  });

  it('leaves other events unchanged', () => {
    expect(
      widget({ event: 'click', action: 'CLOSE_POPUP', config: { key: 'x' } })
        .config,
    ).toEqual({
      key: 'x',
    });
  });
});

describe('normalizeAction: screen events', () => {
  it('accepts connection and alarm events on screens only', () => {
    for (const event of [
      'CONNECTION_LOST',
      'connection-restored',
      'ALARM_RAISED',
      'ALARM_CLEARED',
    ])
      expect(
        screen({ event, action: 'NOTIFY', config: { message: 'x' } }),
      ).toBeTruthy();
    expect(() =>
      widget({ event: 'ALARM_RAISED', action: 'NOTIFY', config: {} }),
    ).toThrow(BadRequestException);
  });

  it('dedupes the alarm filter and refuses bad ids', () => {
    expect(
      screen({
        event: 'ALARM_RAISED',
        action: 'NOTIFY',
        config: { message: 'm', alarmIds: [ALARM, ALARM, ALARM_2] },
      }).config.alarmIds,
    ).toEqual([ALARM, ALARM_2]);
    expect(() =>
      screen({
        event: 'ALARM_CLEARED',
        action: 'NOTIFY',
        config: { message: 'm', alarmIds: ['nope'] },
      }),
    ).toThrow('config.alarmIds');
    expect(() =>
      screen({
        event: 'ALARM_CLEARED',
        action: 'NOTIFY',
        config: { message: 'm', alarmIds: Array(101).fill(ALARM) },
      }),
    ).toThrow('config.alarmIds');
  });
});

describe('normalizeAction: SCADA actions', () => {
  it('normalizes ACK_ALARMS (aliases, optional ids)', () => {
    expect(widget({ event: 'CLICK', action: 'acknowledgeAlarms' })).toEqual({
      event: 'CLICK',
      action: 'ACK_ALARMS',
      target: null,
      config: {},
    });
    expect(
      widget({
        event: 'CLICK',
        action: 'ackAlarms',
        config: { alarmIds: [ALARM, ALARM] },
      }).config,
    ).toEqual({ alarmIds: [ALARM] });
  });

  it('trims NOTIFY messages and defaults the tone', () => {
    expect(
      widget({ event: 'CLICK', action: 'toast', config: { message: ' Hi ' } }),
    ).toMatchObject({
      action: 'NOTIFY',
      config: { message: 'Hi', tone: 'info' },
    });
    expect(
      widget({
        event: 'CLICK',
        action: 'NOTIFY',
        config: { message: 'x', tone: 'error' },
      }).config.tone,
    ).toBe('error');
    for (const config of [
      {},
      { message: '   ' },
      { message: 'x'.repeat(501) },
      { message: 'x', tone: 'loud' },
    ])
      expect(() =>
        widget({ event: 'CLICK', action: 'NOTIFY', config }),
      ).toThrow(BadRequestException);
  });

  it('checks the SET_LANGUAGE locale shape', () => {
    for (const locale of ['en', 'vi-VN', 'zh-Hant-TW'])
      expect(
        widget({ event: 'CLICK', action: 'setLocale', config: { locale } })
          .action,
      ).toBe('SET_LANGUAGE');
    for (const locale of [undefined, '', 'e', 'en_US', 'x'.repeat(21), 5])
      expect(() =>
        widget({ event: 'CLICK', action: 'SET_LANGUAGE', config: { locale } }),
      ).toThrow('config.locale');
  });

  it('checks WRITE_TAG modes and bits', () => {
    for (const mode of ['bit-set', 'bit-clear', 'bit-toggle'])
      expect(
        widget({
          event: 'CLICK',
          action: 'WRITE_TAG',
          target: TAG,
          config: { mode, bit: 31 },
        }).config,
      ).toEqual({ mode, bit: 31 });
    for (const config of [
      { mode: 'bit-set' },
      { mode: 'bit-set', bit: 32 },
      { mode: 'bit-clear', bit: -1 },
      { mode: 'bit-toggle', bit: 1.5 },
      { mode: 'pulse' },
    ])
      expect(() =>
        widget({ event: 'CLICK', action: 'WRITE_TAG', target: TAG, config }),
      ).toThrow(BadRequestException);
  });

  it('normalizes and validates FOCUS_3D (partKey, home view, distance, duration)', () => {
    expect(
      widget({
        event: 'CLICK',
        action: 'focus3d',
        target: TAG,
        config: { partKey: ' CNC46 ', distance: 1.5, duration: 700 },
      }),
    ).toEqual({
      event: 'CLICK',
      action: 'FOCUS_3D',
      target: TAG,
      config: { partKey: 'CNC46', distance: 1.5, duration: 700 },
    });
    expect(
      widget({
        event: 'PART_CLICK',
        action: 'FOCUS_3D',
        target: TAG,
        config: { partKey: '0/1', view: 'home' },
      }),
    ).toEqual({
      event: 'PART_CLICK',
      action: 'FOCUS_3D',
      target: TAG,
      config: { partKey: '0/1', view: 'home' },
    });
    expect(() =>
      widget({ event: 'CLICK', action: 'FOCUS_3D', config: { view: 'home' } }),
    ).toThrow('MODEL_3D');
    for (const config of [
      {},
      { partKey: '   ' },
      { view: 'top' },
      { partKey: 'CNC46', distance: 0 },
      { partKey: 'CNC46', distance: 20 },
      { partKey: 'CNC46', duration: -1 },
      { partKey: 'CNC46', duration: 99_999 },
    ])
      expect(() =>
        widget({ event: 'CLICK', action: 'FOCUS_3D', target: TAG, config }),
      ).toThrow(BadRequestException);
  });
});

describe('assertActionReferences: SCADA actions', () => {
  const findTags = jest.fn();
  const findLanguages = jest.fn();
  const db = {
    projectCodeAsset: { findMany: jest.fn() },
    tag: { findMany: findTags },
    projectLanguage: { findMany: findLanguages },
  } as never;
  const run = (action: string, target: string | null, config: object) =>
    assertActionReferences(db, 'project', [
      {
        label: 'Widget A',
        event: 'CLICK',
        action,
        target,
        config: config as Record<string, unknown>,
      },
    ]);

  beforeEach(() => {
    jest.resetAllMocks();
    findLanguages.mockResolvedValue([{ locale: 'vi' }, { locale: 'en-US' }]);
  });

  it('accepts only languages of the project (when it has any)', async () => {
    await expect(
      run('SET_LANGUAGE', null, { locale: 'en-us' }),
    ).resolves.toBeUndefined();
    await expect(run('SET_LANGUAGE', null, { locale: 'fr' })).rejects.toThrow(
      'not a language of this project',
    );
    findLanguages.mockResolvedValueOnce([]);
    await expect(
      run('SET_LANGUAGE', null, { locale: 'fr' }),
    ).resolves.toBeUndefined();
  });

  it('refuses bit modes on tags that cannot hold an integer', async () => {
    findTags.mockResolvedValue([
      { id: TAG, name: 'Level', dataType: 'Double' },
    ]);
    await expect(
      run('WRITE_TAG', TAG, { mode: 'bit-set', bit: 1 }),
    ).rejects.toThrow('needs an integer tag');
    findTags.mockResolvedValue([{ id: TAG, name: 'Word', dataType: 'UINT16' }]);
    await expect(
      run('WRITE_TAG', TAG, { mode: 'bit-toggle', bit: 1 }),
    ).resolves.toBeUndefined();
    findTags.mockClear();
    await expect(
      run('WRITE_TAG', TAG, { mode: 'set', value: 1 }),
    ).resolves.toBeUndefined();
    expect(findTags).not.toHaveBeenCalled();
  });
});
