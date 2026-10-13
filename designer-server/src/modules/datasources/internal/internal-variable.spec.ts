import { RedisService } from '../../../database/redis.service';
import {
  coerceVariableValue,
  VARIABLE_NAME_PATTERN,
  VARIABLE_VALUE_MAX_BYTES,
  VariableValueError,
} from './internal-variable';
import { InternalVariableStore } from './internal-variable-store.service';

describe('coerceVariableValue', () => {
  it('accepts null for every type (reset)', () => {
    for (const type of ['NUMBER', 'STRING', 'BOOLEAN', 'JSON'])
      expect(coerceVariableValue(type, null)).toBeNull();
  });

  it('converts values to the variable type', () => {
    expect(coerceVariableValue('NUMBER', '12.5')).toBe(12.5);
    expect(coerceVariableValue('number', 3)).toBe(3);
    expect(coerceVariableValue('BOOLEAN', 'true')).toBe(true);
    expect(coerceVariableValue('BOOLEAN', 0)).toBe(false);
    expect(coerceVariableValue('STRING', 7)).toBe('7');
    const json = { temp: 31, list: [1, 2], nested: { ok: true } };
    expect(coerceVariableValue('JSON', json)).toEqual(json);
    expect(coerceVariableValue('JSON', [1, 'a'])).toEqual([1, 'a']);
  });

  it('rejects values that do not fit', () => {
    expect(() => coerceVariableValue('NUMBER', 'abc')).toThrow(
      VariableValueError,
    );
    expect(() => coerceVariableValue('NUMBER', '')).toThrow(VariableValueError);
    expect(() => coerceVariableValue('BOOLEAN', 'maybe')).toThrow(
      VariableValueError,
    );
    expect(() => coerceVariableValue('STRING', { a: 1 })).toThrow(
      VariableValueError,
    );
    expect(() => coerceVariableValue('NUMBER', undefined)).toThrow(
      VariableValueError,
    );
    expect(() =>
      coerceVariableValue('JSON', 'x'.repeat(VARIABLE_VALUE_MAX_BYTES + 1)),
    ).toThrow(VariableValueError);
  });

  it('accepts names usable as script keys', () => {
    for (const name of ['weather', '_tmp', 'Line1.speed', 'nhiệtĐộ'])
      expect(VARIABLE_NAME_PATTERN.test(name)).toBe(true);
    for (const name of ['1abc', 'a b', 'a-b', ''])
      expect(VARIABLE_NAME_PATTERN.test(name)).toBe(false);
  });
});

describe('InternalVariableStore without Redis', () => {
  const redis = {
    run: jest.fn().mockResolvedValue(undefined),
    key: (name: string) => name,
  } as unknown as RedisService;

  it('keeps values in memory until removed or cleared', async () => {
    const store = new InternalVariableStore(redis);
    const value = {
      value: { a: 1 },
      quality: 'Good',
      timestamp: 't',
      readAt: 1,
    };
    await store.write('ds', 'iv|1', value);
    expect((await store.read('ds', ['iv|1', 'iv|2'])).get('iv|1')).toEqual(
      value,
    );
    expect((await store.read('ds', ['iv|2'])).size).toBe(0);
    await store.remove('ds', ['iv|1']);
    expect((await store.read('ds', ['iv|1'])).size).toBe(0);
    await store.write('ds', 'iv|3', value);
    await store.clear('ds');
    expect((await store.read('ds', ['iv|3'])).size).toBe(0);
  });
});
