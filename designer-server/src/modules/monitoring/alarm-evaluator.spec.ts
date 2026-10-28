import {
  conditionHolds,
  historyBucketMs,
  evaluateAlarm,
  sampleParts,
  shouldStoreSample,
} from './alarm-evaluator';

const hi = { kind: 'HI', limit: 80, limitText: null, deadband: 5, delayMs: 0 };
const good = (value: unknown) => ({ value, quality: 'GOOD' });

describe('alarm evaluator', () => {
  it('raises at the limit and clears only past the deadband', () => {
    let state = { active: false };
    let step = evaluateAlarm(hi, state, good(80), 0);
    expect(step.action).toBe('raise');
    state = step.state;
    step = evaluateAlarm(hi, state, good(77), 1);
    expect(step.action).toBeNull();
    step = evaluateAlarm(hi, step.state, good(74), 2);
    expect(step.action).toBe('clear');
  });

  it('waits for the delay before raising and ignores bad quality', () => {
    const delayed = { ...hi, delayMs: 3000 };
    let step = evaluateAlarm(delayed, { active: false }, good(90), 1000);
    expect(step.action).toBeNull();
    step = evaluateAlarm(delayed, step.state, good(90), 3500);
    expect(step.action).toBeNull();
    step = evaluateAlarm(delayed, step.state, good(90), 4000);
    expect(step.action).toBe('raise');
    expect(
      evaluateAlarm(hi, { active: false }, { value: 99, quality: 'BAD' }, 0)
        .action,
    ).toBeNull();
    // A dip below the limit restarts the delay.
    step = evaluateAlarm(
      delayed,
      { active: false, pendingSince: 0 },
      good(10),
      2000,
    );
    expect(step.state.pendingSince).toBeUndefined();
  });

  it('handles low limits, digital states and values', () => {
    expect(conditionHolds({ ...hi, kind: 'LO', limit: 10 }, 9, false)).toBe(
      true,
    );
    expect(conditionHolds({ ...hi, kind: 'LO', limit: 10 }, 12, true)).toBe(
      true,
    );
    expect(conditionHolds({ ...hi, kind: 'ON' }, true, false)).toBe(true);
    expect(conditionHolds({ ...hi, kind: 'OFF' }, 'running', false)).toBe(
      false,
    );
    expect(
      conditionHolds(
        { ...hi, kind: 'EQ', limit: null, limitText: 'Fault' },
        'Fault',
        false,
      ),
    ).toBe(true);
    expect(
      conditionHolds(
        { ...hi, kind: 'NE', limit: 3, limitText: null },
        3,
        false,
      ),
    ).toBe(false);
    expect(conditionHolds(hi, 'abc', false)).toBeUndefined();
  });

  it('stores history on change, deadband and heartbeat', () => {
    const options = { minIntervalMs: 1000, heartbeatMs: 60_000 };
    const last = { value: 10, quality: 'GOOD', at: 0 };
    expect(shouldStoreSample(undefined, good(1) as never, 0, 0, options)).toBe(
      true,
    );
    expect(
      shouldStoreSample(last, { value: 11, quality: 'GOOD' }, 0, 500, options),
    ).toBe(false);
    expect(
      shouldStoreSample(last, { value: 11, quality: 'GOOD' }, 0, 1500, options),
    ).toBe(true);
    expect(
      shouldStoreSample(
        last,
        { value: 10.5, quality: 'GOOD' },
        1,
        1500,
        options,
      ),
    ).toBe(false);
    expect(
      shouldStoreSample(
        last,
        { value: 10, quality: 'GOOD' },
        0,
        61_000,
        options,
      ),
    ).toBe(true);
    expect(sampleParts(true)).toEqual({ valueNum: 1, valueText: null });
    expect(sampleParts('Run')).toEqual({ valueNum: null, valueText: 'Run' });
  });

  it('sizes history buckets to the point budget', () => {
    expect(historyBucketMs(0, 999, 100)).toBe(20);
    expect(historyBucketMs(0, 86_400_000 - 1, 1000)).toBe(172_800);
    expect(historyBucketMs(0, 0, 3)).toBe(1);
  });
});
