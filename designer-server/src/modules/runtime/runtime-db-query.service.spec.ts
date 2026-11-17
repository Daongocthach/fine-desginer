import { RuntimeDbQueryService } from './runtime-db-query.service';
import type { RuntimeSqlService } from './runtime-sql.service';

function service(execute = jest.fn()) {
  const sql = { execute } as unknown as RuntimeSqlService;
  return { query: new RuntimeDbQueryService(sql), execute };
}

describe('RuntimeDbQueryService', () => {
  it('maps a SELECT result to named rows', async () => {
    const { query, execute } = service(
      jest.fn().mockResolvedValue({
        durationMs: 3,
        results: [
          {
            index: 0,
            startLine: 1,
            statement: 'SELECT',
            columns: ['id', 'name'],
            rows: [
              ['a', 'Xưởng 1'],
              ['b', null],
            ],
            truncated: false,
            changes: null,
            lastInsertRowid: null,
            durationMs: 1,
          },
        ],
      }),
    );

    const outcome = await query.query('p1', 'SELECT id, name FROM workshops', 50);

    expect(execute).toHaveBeenCalledWith(
      'p1',
      { sql: 'SELECT id, name FROM workshops', maxRows: 50 },
      expect.objectContaining({ role: 'system' }),
    );
    expect(outcome.success).toBe(true);
    expect(outcome.columns).toEqual([
      { key: 'id', name: 'id' },
      { key: 'name', name: 'name' },
    ]);
    expect(outcome.rows).toEqual([
      { id: 'a', name: 'Xưởng 1' },
      { id: 'b', name: null },
    ]);
    expect(outcome.rowCount).toBe(2);
  });

  it('refuses a write without running it', async () => {
    const { query, execute } = service();

    const outcome = await query.query('p1', 'DELETE FROM projects', 50);

    expect(execute).not.toHaveBeenCalled();
    expect(outcome).toMatchObject({ success: false, errorCode: 'INVALID_QUERY' });
  });

  it('refuses several statements at once', async () => {
    const { query, execute } = service();

    const outcome = await query.query('p1', 'SELECT 1; SELECT 2', 50);

    expect(execute).not.toHaveBeenCalled();
    expect(outcome).toMatchObject({ success: false, errorCode: 'INVALID_QUERY' });
  });

  it('reports a failed execution as QUERY_FAILED', async () => {
    const { query } = service(jest.fn().mockRejectedValue(new Error('no such table')));

    const outcome = await query.query('p1', 'SELECT * FROM missing', 50);

    expect(outcome).toMatchObject({ success: false, errorCode: 'QUERY_FAILED' });
  });
});
