import { BadRequestException } from '@nestjs/common';
import type { LegacyWidget } from '../../hmi-core';
import {
  assertWithinWriteLimits,
  collectWriteLimits,
  type WriteLimits,
} from './write-limits';

const TAG = '00000000-0000-4000-8000-0000000000b1';
const OTHER = '00000000-0000-4000-8000-0000000000b2';

function widget(id: string, extra: Partial<LegacyWidget> = {}): LegacyWidget {
  return { id, type: 'NUMERIC_INPUT', config: {}, bindings: [], ...extra };
}

function input(
  id: string,
  config: Record<string, unknown>,
  binding: Record<string, unknown> = {},
): LegacyWidget {
  return widget(id, {
    config,
    bindings: [
      { property: 'value', tagId: TAG, bindingType: 'TWO_WAY', ...binding },
    ],
  });
}

function rejects(limits: WriteLimits, value: unknown, tagId = TAG) {
  expect(() => assertWithinWriteLimits(limits, tagId, value)).toThrow(
    new BadRequestException(
      'Value is outside the limits of the widgets writing this tag',
    ),
  );
}

function accepts(limits: WriteLimits, value: unknown, tagId = TAG) {
  expect(() => assertWithinWriteLimits(limits, tagId, value)).not.toThrow();
}

describe('collectWriteLimits', () => {
  it('uses the min/max of a NUMERIC_INPUT writing the tag', () => {
    const limits = collectWriteLimits([input('in', { min: 0, max: 100 })]);
    expect(limits.get(TAG)).toEqual({ min: 0, max: 100 });
    rejects(limits, 150);
    rejects(limits, -1);
    accepts(limits, 50);
    accepts(limits, 0);
    accepts(limits, 100);
  });

  it('converts the widget range to tag units through the binding transform', () => {
    expect(
      collectWriteLimits([
        input('in', { max: 100 }, { config: { scale: 10 } }),
      ]).get(TAG),
    ).toEqual({ max: 10 });
    // `transform` wins over `config`, like the web client.
    expect(
      collectWriteLimits([
        input(
          'in',
          { min: 10, max: 110 },
          { transform: { multiplier: 2, offset: 10 }, config: { scale: 100 } },
        ),
      ]).get(TAG),
    ).toEqual({ min: 0, max: 50 });
  });

  it('swaps the bounds for a negative factor', () => {
    expect(
      collectWriteLimits([
        input('in', { min: 0, max: 100 }, { config: { multiplier: -2 } }),
      ]).get(TAG),
    ).toEqual({ min: -50, max: 0 });
    expect(
      collectWriteLimits([
        input('in', { min: 5 }, { config: { scale: -1 } }),
      ]).get(TAG),
    ).toEqual({ max: -5 });
  });

  it('leaves bindings that cannot be inverted unlimited', () => {
    for (const config of [
      { rules: [{ operator: 'eq', value: 1, result: 'On' }] },
      { format: '{value} °C' },
      { scale: 0 },
    ])
      expect(
        collectWriteLimits([input('in', { min: 0, max: 100 }, { config })]).get(
          TAG,
        ),
      ).toBeNull();
  });

  it('ignores read bindings and other properties', () => {
    const limits = collectWriteLimits([
      input('gauge', { min: 0, max: 100 }, { bindingType: 'READ' }),
      input('text', { min: 0, max: 100 }, { property: 'text', tagId: OTHER }),
    ]);
    expect(limits.has(TAG)).toBe(false);
    expect(limits.get(OTHER)).toBeNull();
  });

  it('makes a tag unlimited when one writer has no limit', () => {
    const limits = collectWriteLimits([
      input('limited', { min: 0, max: 100 }),
      input('free', {}, { bindingType: 'WRITE' }),
    ]);
    expect(limits.get(TAG)).toBeNull();
    accepts(limits, 1_000);
  });

  it('merges the ranges of several writers into the widest one', () => {
    const limits = collectWriteLimits([
      input('a', { min: 0, max: 100 }),
      input('b', { min: -10, max: 50 }),
      input('c', { min: 5 }),
    ]);
    // `c` has no max, so the merged range has none either.
    expect(limits.get(TAG)).toEqual({ min: -10 });
  });

  it('uses the min/max of a WRITE_TAG action', () => {
    const limits = collectWriteLimits([
      widget('button', {
        type: 'BUTTON',
        actions: [
          {
            event: 'click',
            action: 'WRITE_TAG',
            target: TAG,
            config: { mode: 'increment', value: 1, max: 10 },
          },
          {
            event: 'click',
            type: 'write_tag',
            target: OTHER,
            config: { mode: 'set', value: 1 },
          },
          { event: 'click', action: 'NAVIGATE_SCREEN', target: 'screen' },
        ],
      }),
    ]);
    expect(limits.get(TAG)).toEqual({ max: 10 });
    expect(limits.get(OTHER)).toEqual({ min: 1, max: 1 });
    expect(limits.size).toBe(2);
    rejects(limits, 11);
    accepts(limits, 10);
  });

  it('limits set and toggle actions to the values they write', () => {
    const limits = collectWriteLimits([
      widget('buttons', {
        type: 'BUTTON',
        actions: [
          {
            event: 'click',
            action: 'WRITE_TAG',
            target: TAG,
            config: { mode: 'set', value: 1 },
          },
          {
            event: 'click',
            action: 'WRITE_TAG',
            target: OTHER,
            config: { mode: 'toggle' },
          },
        ],
      }),
    ]);
    accepts(limits, 1);
    rejects(limits, 9_999);
    rejects(limits, -1);
    accepts(limits, 0, OTHER);
    accepts(limits, true, OTHER);
    rejects(limits, 2, OTHER);
  });

  it('leaves tags that scripts or event handlers write unlimited', () => {
    const button = widget('button', {
      type: 'BUTTON',
      actions: [
        {
          event: 'click',
          action: 'WRITE_TAG',
          target: TAG,
          config: { mode: 'set', value: 1 },
        },
        {
          event: 'click',
          action: 'RUN_SCRIPT',
          config: { writeTagIds: [TAG] },
        },
        {
          event: 'click',
          action: 'WRITE_TAG',
          target: OTHER,
          config: { mode: 'set', value: 1 },
        },
      ],
    });
    expect(collectWriteLimits([button]).get(TAG)).toBeNull();
    expect(collectWriteLimits([button], [OTHER]).get(OTHER)).toBeNull();
  });

  it('collects WRITE_TAG actions of press events; bit modes are unlimited', () => {
    const limits = collectWriteLimits([
      widget('jog', {
        type: 'BUTTON',
        actions: [
          {
            event: 'PRESS',
            action: 'WRITE_TAG',
            target: TAG,
            config: { mode: 'bit-set', bit: 3, min: 0, max: 1 },
          },
          {
            event: 'WHILE_PRESSED',
            action: 'WRITE_TAG',
            target: OTHER,
            config: { mode: 'increment', value: 1, max: 5, intervalMs: 250 },
          },
        ],
      }),
    ]);
    expect(limits.get(TAG)).toBeNull();
    accepts(limits, 8);
    expect(limits.get(OTHER)).toEqual({ max: 5 });
    rejects(limits, 6, OTHER);
  });

  it('leaves set actions with a text value unlimited', () => {
    const limits = collectWriteLimits([
      widget('button', {
        type: 'BUTTON',
        actions: [
          {
            event: 'click',
            action: 'WRITE_TAG',
            target: TAG,
            config: { mode: 'set', value: 'AUTO' },
          },
        ],
      }),
    ]);
    expect(limits.get(TAG)).toBeNull();
  });
});

describe('assertWithinWriteLimits', () => {
  const limits: WriteLimits = new Map([[TAG, { min: 0, max: 1 }]]);

  it('checks strings and booleans as the numbers the drivers write', () => {
    accepts(limits, true);
    accepts(limits, false);
    accepts(limits, ' 1 ');
    rejects(limits, '150');
    rejects(limits, '-1');
  });

  it('refuses values that are not a number on a limited tag', () => {
    rejects(limits, 'abc');
    rejects(limits, '');
    rejects(limits, null);
    rejects(limits, Number.NaN);
  });

  it('accepts tags without a limit', () => {
    accepts(limits, 150, OTHER);
    accepts(new Map([[TAG, null]]), 150);
  });
});
