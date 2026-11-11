import { readJsonPath } from './http-api-json-path';

describe('readJsonPath', () => {
  const json = {
    access_token: 'abc',
    data: { token: 'tok', n: 0, nothing: null },
    items: [{ id: 7 }, { id: 8 }],
    'dotted.key': 'skip',
  };

  it('reads top-level and nested keys, with or without $.', () => {
    expect(readJsonPath(json, 'access_token')).toBe('abc');
    expect(readJsonPath(json, '$.access_token')).toBe('abc');
    expect(readJsonPath(json, 'data.token')).toBe('tok');
    expect(readJsonPath(json, '$.data.token')).toBe('tok');
  });

  it('reads numeric array indexes', () => {
    expect(readJsonPath(json, 'items.0.id')).toBe(7);
    expect(readJsonPath(json, '$.items.1.id')).toBe(8);
    expect(readJsonPath([10, 20], '1')).toBe(20);
  });

  it('returns falsy and null values as they are', () => {
    expect(readJsonPath(json, 'data.n')).toBe(0);
    expect(readJsonPath(json, 'data.nothing')).toBeNull();
  });

  it('returns undefined when the path is not there', () => {
    expect(readJsonPath(json, 'missing')).toBeUndefined();
    expect(readJsonPath(json, 'data.missing.deeper')).toBeUndefined();
    expect(readJsonPath(json, 'items.5.id')).toBeUndefined();
    expect(readJsonPath(json, 'items.first')).toBeUndefined();
    expect(readJsonPath(json, 'access_token.length')).toBeUndefined();
    expect(readJsonPath(json, 'data..token')).toBeUndefined();
    expect(readJsonPath(null, 'a')).toBeUndefined();
  });

  it('does not read inherited properties', () => {
    expect(readJsonPath({}, 'constructor')).toBeUndefined();
    expect(readJsonPath({}, '__proto__')).toBeUndefined();
  });

  it('returns the whole answer for the root path', () => {
    expect(readJsonPath(json, '$')).toBe(json);
  });
});
