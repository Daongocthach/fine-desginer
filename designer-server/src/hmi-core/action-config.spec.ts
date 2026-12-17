import { writeActionValue } from './binding';
import { checkActionConfig } from './document-action-checks';
import { convertAction } from './legacy-convert-helpers';
import type { Issue, NodeAction } from './types';

const TAG = 'e0000000-0000-4000-8000-000000000001';
const ALARM = 'a0000000-0000-4000-8000-000000000001';

describe('writeActionValue: bit modes', () => {
  it('sets, clears and flips one bit of the current integer', () => {
    expect(writeActionValue('bit-set', undefined, 0b0100, 0)).toBe(0b0101);
    expect(writeActionValue('bit-set', undefined, 0b0101, 0)).toBe(0b0101);
    expect(writeActionValue('bit-clear', undefined, 0b0101, 2)).toBe(0b0001);
    expect(writeActionValue('bit-clear', undefined, 0b0001, 2)).toBe(0b0001);
    expect(writeActionValue('bit-toggle', undefined, 0b0001, 0)).toBe(0);
    expect(writeActionValue('bit-toggle', undefined, 0, 3)).toBe(8);
  });

  it('handles bit 31, large unsigned and negative values', () => {
    expect(writeActionValue('bit-set', undefined, 0, 31)).toBe(2 ** 31);
    expect(writeActionValue('bit-clear', undefined, 0xffffffff, 31)).toBe(
      0x7fffffff,
    );
    expect(writeActionValue('bit-clear', undefined, -1, 0)).toBe(-2);
  });

  it('treats a non-number current value as 0 and needs a valid bit', () => {
    expect(writeActionValue('bit-set', undefined, 'x', 1)).toBe(2);
    expect(writeActionValue('bit-set', undefined, true, 1)).toBe(2);
    expect(writeActionValue('bit-set', undefined, undefined, 4)).toBe(16);
    expect(writeActionValue('bit-set', undefined, 1, 32)).toBeUndefined();
    expect(writeActionValue('bit-set', undefined, 1)).toBeUndefined();
  });

  it('keeps the old modes', () => {
    expect(writeActionValue('set', 5, 1)).toBe(5);
    expect(writeActionValue('toggle', undefined, 0)).toBe(1);
    expect(writeActionValue('increment', 2, 3)).toBe(5);
  });
});

describe('checkActionConfig (document actions)', () => {
  const issues = (action: Partial<NodeAction>) => {
    const list: Issue[] = [];
    checkActionConfig(
      { id: 'a', event: 'click', ...action } as NodeAction,
      'p',
      list,
    );
    return list.map((issue) => issue.message);
  };

  it('checks write modes and bits', () => {
    expect(
      issues({ type: 'writeTag', config: { mode: 'bit-set', bit: 7 } }),
    ).toEqual([]);
    expect(issues({ type: 'writeTag', config: { mode: 'bit-set' } })[0]).toMatch(
      /Invalid write mode.*config.bit/,
    );
    expect(
      issues({ type: 'writeTag', config: { mode: 'bit-clear', bit: 32 } }),
    ).toHaveLength(1);
    expect(issues({ type: 'writeTag', config: { mode: 'set' } })).toEqual([
      'Write "set" needs a value',
    ]);
  });

  it('checks ackAlarms, notify and setLanguage configs', () => {
    expect(issues({ type: 'ackAlarms' })).toEqual([]);
    expect(issues({ type: 'ackAlarms', config: { alarmIds: [ALARM] } })).toEqual(
      [],
    );
    expect(
      issues({ type: 'ackAlarms', config: { alarmIds: ['x'] } }),
    ).toHaveLength(1);
    expect(issues({ type: 'notify', config: { message: 'Hi' } })).toEqual([]);
    expect(issues({ type: 'notify', config: { message: '' } })).toHaveLength(1);
    expect(
      issues({ type: 'notify', config: { message: 'x', tone: 'loud' } as never }),
    ).toHaveLength(1);
    expect(issues({ type: 'setLanguage', config: { locale: 'vi' } })).toEqual(
      [],
    );
    expect(issues({ type: 'setLanguage', config: {} })).toHaveLength(1);
    expect(
      issues({ type: 'focus3d', config: { partKey: 'CNC46', distance: 1.5, duration: 700 } }),
    ).toEqual([]);
    expect(issues({ type: 'focus3d', config: { view: 'home' } })).toEqual([]);
    expect(issues({ type: 'focus3d', config: {} })).toHaveLength(1);
    expect(
      issues({ type: 'focus3d', config: { view: 'side' as never } }),
    ).toHaveLength(1);
    expect(
      issues({ type: 'focus3d', config: { partKey: 'CNC46', distance: 0 } }),
    ).toHaveLength(1);
  });
});

describe('convertAction: SCADA actions', () => {
  it('maps the new legacy actions to document action types', () => {
    expect(
      convertAction(
        { event: 'CLICK', action: 'ACK_ALARMS', config: {} },
        'fallback',
      )?.type,
    ).toBe('ackAlarms');
    expect(
      convertAction(
        { event: 'click', action: 'toast', config: { message: 'm' } },
        'fallback',
      )?.type,
    ).toBe('notify');
    expect(
      convertAction(
        { event: 'CLICK', action: 'SET_LANGUAGE', config: { locale: 'en' } },
        'fallback',
      )?.type,
    ).toBe('setLanguage');
    expect(
      convertAction(
        {
          event: 'CLICK',
          action: 'FOCUS_3D',
          target: TAG,
          config: { partKey: 'CNC46', duration: 600 },
        },
        'fallback',
      ),
    ).toMatchObject({
      type: 'focus3d',
      target: TAG,
      config: { partKey: 'CNC46', duration: 600 },
    });
  });

  it('keeps bit write modes', () => {
    expect(
      convertAction(
        {
          event: 'CLICK',
          action: 'WRITE_TAG',
          target: TAG,
          config: { mode: 'bit-toggle', bit: 2 },
        },
        'fallback',
      )?.config,
    ).toEqual({ mode: 'bit-toggle', bit: 2 });
  });

  it('leaves press and alarm events in the legacy rows', () => {
    expect(
      convertAction(
        { event: 'PRESS', action: 'WRITE_TAG', target: TAG, config: {} },
        'fallback',
      ),
    ).toBeNull();
  });
});
