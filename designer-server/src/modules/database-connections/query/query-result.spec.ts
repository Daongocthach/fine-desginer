import {
  columnKeys,
  normalizeCell,
  normalizeQueryResult,
  QUERY_CELL_MAX_LENGTH,
  QUERY_RESULT_MAX_BYTES,
} from './query-result';

describe('normalizeCell', () => {
  it('returns JSON-safe values', () => {
    expect(normalizeCell(null)).toBeNull();
    expect(normalizeCell(undefined)).toBeNull();
    expect(normalizeCell(42)).toBe(42);
    expect(normalizeCell(Number.NaN)).toBe('NaN');
    expect(normalizeCell(BigInt('9007199254740993'))).toBe('9007199254740993');
    expect(normalizeCell(true)).toBe(true);
    expect(normalizeCell(new Date('2026-10-07T01:02:03.000Z'))).toBe(
      '2026-10-07T01:02:03.000Z',
    );
    expect(normalizeCell(new Date('invalid'))).toBeNull();
    expect(normalizeCell(Buffer.from('secret'))).toBeNull();
    expect(normalizeCell({ a: 1, b: BigInt(2) })).toBe('{"a":1,"b":"2"}');
  });

  it('cuts long text', () => {
    const value = normalizeCell('x'.repeat(QUERY_CELL_MAX_LENGTH + 50));
    expect(typeof value === 'string' && value.length).toBe(
      QUERY_CELL_MAX_LENGTH + 1,
    );
  });
});

describe('columnKeys', () => {
  it('gives every column a unique, non-empty key', () => {
    expect(columnKeys(['id', 'id', '', '?column?', 'id'])).toEqual([
      'id',
      'id_2',
      'column_3',
      'column_4',
      'id_3',
    ]);
  });
});

describe('normalizeQueryResult', () => {
  it('maps array rows to objects keyed by column key and flags binary columns', () => {
    const result = normalizeQueryResult({
      columns: [
        { name: 'id', type: 'number' },
        { name: 'id' },
        { name: 'blob' },
      ],
      rows: [
        [1, 2, Buffer.from('a')],
        [3, 4, null],
      ],
      truncated: false,
    });
    expect(result.columns).toEqual([
      { key: 'id', name: 'id', type: 'number' },
      { key: 'id_2', name: 'id' },
      { key: 'blob', name: 'blob', binary: true },
    ]);
    expect(result.rows).toEqual([
      { id: 1, id_2: 2, blob: null },
      { id: 3, id_2: 4, blob: null },
    ]);
    expect(result).toMatchObject({ rowCount: 2, truncated: false });
  });

  it('stops at the size limit and reports truncation', () => {
    const big = 'x'.repeat(QUERY_CELL_MAX_LENGTH);
    const rows = Array.from(
      {
        length: Math.ceil(QUERY_RESULT_MAX_BYTES / QUERY_CELL_MAX_LENGTH) + 10,
      },
      () => [big],
    );
    const result = normalizeQueryResult({
      columns: [{ name: 'text' }],
      rows,
      truncated: false,
    });
    expect(result.truncated).toBe(true);
    expect(result.rowCount).toBeLessThan(rows.length);
  });
});
