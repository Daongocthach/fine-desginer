import { httpJsonToTable } from './http-json-to-table';

describe('httpJsonToTable', () => {
  it('resolves nested paths and numeric array indexes, retaining column order', () => {
    expect(
      httpJsonToTable(
        { result: [{ items: [{ a: 1 }, { b: true, a: null }] }] },
        'result.0.items',
      ),
    ).toEqual({
      columns: [
        { key: 'a', type: 'number' },
        { key: 'b', type: 'boolean' },
      ],
      rows: [{ a: 1 }, { b: true, a: null }],
      truncated: false,
    });
  });
  it.each([7, '12', true, null])('wraps scalar %p in value', (value) => {
    expect(httpJsonToTable(value, '').rows).toEqual([{ value }]);
  });
  it('handles objects, heterogeneous arrays, empty arrays and all-null columns', () => {
    expect(httpJsonToTable({ a: null, b: '42' }, '').columns).toEqual([
      { key: 'a', type: 'string' },
      { key: 'b', type: 'string' },
    ]);
    expect(httpJsonToTable([1, null, { x: true }], '').rows).toEqual([
      { value: 1 },
      { value: null },
      { x: true },
    ]);
    expect(httpJsonToTable([], '')).toEqual({
      columns: [],
      rows: [],
      truncated: false,
    });
  });
  it('flattens one level and stringifies deeper objects and arrays', () => {
    expect(
      httpJsonToTable({ a: { b: 1, c: { d: 2 } }, list: [true, [1, 2]] }, '')
        .rows,
    ).toEqual([
      { 'a.b': 1, 'a.c': '{"d":2}', 'list.0': true, 'list.1': '[1,2]' },
    ]);
  });
  it('truncates at the row limit', () => {
    expect(httpJsonToTable([1, 2, 3], '', 2)).toMatchObject({
      rows: [{ value: 1 }, { value: 2 }],
      truncated: true,
    });
    expect(httpJsonToTable([1, 2], '', 2).truncated).toBe(false);
  });
  it.each(['missing', 'data.missing', 'data.9', 'toString'])(
    'rejects missing or inherited rowsPath %s',
    (path) => {
      expect(() => httpJsonToTable({ data: [] }, path)).toThrow(
        'rowsPath not found',
      );
    },
  );
  it('converts the running_products shape into four rows and six columns', () => {
    const data = [2, 3, 4, 5].map((setno) => ({
      area: 'x9',
      id: setno,
      product: 'A2002041',
      setno,
      system: 'sandcore',
      time_updated: '2026-01-01',
    }));
    const table = httpJsonToTable({ data, status: true }, 'data');
    expect(table.rows).toHaveLength(4);
    expect(table.columns).toHaveLength(6);
    expect(table.columns.find((column) => column.key === 'setno')?.type).toBe(
      'number',
    );
  });
});
