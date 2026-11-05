import { BadRequestException, RequestTimeoutException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import type { AuditService } from '../audit/audit.service';
import { RuntimeStoreService } from '../runtime-store/runtime-store.service';
import { RuntimeSqlRequestDto } from './dto/runtime-sql.dto';
import { RuntimeSqlService } from './runtime-sql.service';
const PROJECT = '10000000-0000-4000-8000-000000000001';
const USER: AuthUser = {
  id: PROJECT,
  username: 'admin',
  role: 'ADMIN',
  sessionId: PROJECT,
};
class QuickTimeoutSql extends RuntimeSqlService {
  protected timeoutMs() {
    return 1;
  }
}
describe('runtime SQL tool with real worker and SQLite', () => {
  let root: string,
    store: RuntimeStoreService,
    service: RuntimeSqlService,
    log: jest.Mock;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'runtime-query-'));
    store = new RuntimeStoreService(
      new ConfigService({ RUNTIME_DATA_DIR: root }),
    );
    log = jest.fn();
    service = new RuntimeSqlService(store, { log } as unknown as AuditService);
  });
  afterEach(async () => {
    await store.onApplicationShutdown();
    rmSync(root, { force: true, recursive: true });
  });
  const execute = (sql: string, maxRows = 1000) =>
    service.execute(PROJECT, { sql, maxRows }, USER);

  it('schema and read-only queries do not create a missing project database', async () => {
    expect(await service.schema(PROJECT)).toEqual({ tables: [] });
    expect((await execute('SELECT 1 AS n')).results[0].rows).toEqual([[1]]);
    await expect(execute('SELECT * FROM absent')).rejects.toMatchObject({
      response: {
        code: 'RUNTIME_SQL_ERROR',
        details: {
          statementIndex: 0,
          startLine: 1,
          message: expect.stringContaining('no such table'),
        },
      },
    });
    expect(existsSync(store.projectDir(PROJECT))).toBe(false);
  });
  it('executes a batch/trigger atomically and returns the exact result shape and schema', async () => {
    const result = await execute(
      `CREATE TABLE t (id INTEGER PRIMARY KEY, text TEXT, n INTEGER DEFAULT 0);\nCREATE TRIGGER tr AFTER INSERT ON t BEGIN UPDATE t SET n=CASE WHEN new.id=1 THEN 7 ELSE 8 END WHERE id=new.id; END;\nINSERT INTO t(text) VALUES ('a;b');\nUPDATE t SET text='new' WHERE id=1;\nSELECT * FROM t; DELETE FROM t WHERE id=999;`,
    );
    expect(result.results).toHaveLength(6);
    expect(result.results[0]).toEqual({
      index: 0,
      startLine: 1,
      statement:
        'CREATE TABLE t (id INTEGER PRIMARY KEY, text TEXT, n INTEGER DEFAULT 0)',
      columns: [],
      rows: [],
      truncated: false,
      changes: null,
      lastInsertRowid: null,
      durationMs: expect.any(Number),
    });
    expect(result.results[2]).toMatchObject({
      index: 2,
      startLine: 3,
      changes: 1,
      lastInsertRowid: 1,
    });
    expect(result.results[3]).toMatchObject({
      changes: 1,
      lastInsertRowid: null,
    });
    expect(result.results[4]).toMatchObject({
      columns: ['id', 'text', 'n'],
      rows: [[1, 'new', 7]],
      changes: null,
      lastInsertRowid: null,
    });
    expect(result.results[5].changes).toBe(0);
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
    expect(await service.schema(PROJECT)).toEqual({
      tables: [
        {
          name: 't',
          rowCount: 1,
          columns: [
            {
              name: 'id',
              type: 'INTEGER',
              notNull: false,
              primaryKey: true,
              defaultValue: null,
            },
            {
              name: 'text',
              type: 'TEXT',
              notNull: false,
              primaryKey: false,
              defaultValue: null,
            },
            {
              name: 'n',
              type: 'INTEGER',
              notNull: false,
              primaryKey: false,
              defaultValue: '0',
            },
          ],
        },
      ],
    });
    expect(log).toHaveBeenLastCalledWith(
      expect.objectContaining({
        action: 'RUNTIME_SQL_EXECUTE',
        userId: USER.id,
        projectId: PROJECT,
        detail: expect.objectContaining({
          statementCount: 6,
          success: true,
          error: null,
        }),
      }),
    );
  });
  it('allows normal schema maintenance/autoincrement and the read-only PRAGMA allowlist', async () => {
    await execute(
      'CREATE TABLE t(id INTEGER PRIMARY KEY AUTOINCREMENT, n); INSERT INTO t(n) VALUES(1); CREATE INDEX ix ON t(n); ALTER TABLE t ADD COLUMN more TEXT; ANALYZE t; REINDEX ix',
    );
    const result = await execute(
      'PRAGMA table_info(t); PRAGMA table_xinfo(t); PRAGMA table_list; PRAGMA index_list(t); PRAGMA index_info(ix); PRAGMA foreign_key_list(t)',
    );
    expect(result.results).toHaveLength(6);
    expect(result.results[0].rows).toHaveLength(3);
    expect((await execute('SELECT id FROM t')).results[0].rows).toEqual([[1]]);
  });

  it('rolls back the first write when statement 2 fails, reporting its source line', async () => {
    await execute('CREATE TABLE t(n UNIQUE); INSERT INTO t VALUES(1)');
    await expect(
      execute(
        'INSERT INTO t VALUES(2);\n-- header\nINSERT INTO missing VALUES(3)',
      ),
    ).rejects.toMatchObject({
      response: {
        code: 'RUNTIME_SQL_ERROR',
        details: {
          statementIndex: 1,
          startLine: 3,
          message: expect.stringContaining('no such table'),
        },
      },
    });
    expect((await execute('SELECT n FROM t')).results[0].rows).toEqual([[1]]);
    await expect(
      execute('CREATE TABLE rollback_me(n); SELECT * FROM missing'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect((await service.schema(PROJECT)).tables.map((t) => t.name)).toEqual([
      't',
    ]);
    expect(log.mock.calls.some(([e]) => e.detail.success === false)).toBe(true);
  });
  it('rejects forbidden batch statements before any file or write exists', async () => {
    await expect(
      execute("CREATE TABLE t(n);\nATTACH 'x.db' AS x"),
    ).rejects.toMatchObject({
      response: {
        code: 'RUNTIME_SQL_FORBIDDEN',
        details: { statementIndex: 1, startLine: 2 },
      },
    });
    expect(store.exists(PROJECT)).toBe(false);
    expect(log).toHaveBeenLastCalledWith(
      expect.objectContaining({
        detail: expect.objectContaining({ success: false, statementCount: 2 }),
      }),
    );
  });
  it('masks hashes including aliased original columns, preserves null, formats blobs and caps cells', async () => {
    await execute(
      "CREATE TABLE secrets(id, password_hash, token_hash); INSERT INTO secrets VALUES(1,'hidden',NULL)",
    );
    const result = (
      await execute(
        "SELECT password_hash, password_hash AS visible, token_hash, zeroblob(12) AS b, printf('%.*c',11000,'a') AS text FROM secrets",
      )
    ).results[0];
    expect(result.rows[0].slice(0, 4)).toEqual([
      '••••',
      '••••',
      null,
      '<blob 12 bytes>',
    ]);
    expect((result.rows[0][4] as string).length).toBe(10000);
    expect(JSON.stringify(result)).not.toContain('hidden');
  });
  it('caps maxRows per statement and marks only results with further rows truncated', async () => {
    const result = await execute(
      'WITH RECURSIVE n(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM n WHERE x<5) SELECT x FROM n; SELECT 1',
      2,
    );
    expect(result.results[0]).toMatchObject({
      rows: [[1], [2]],
      truncated: true,
      changes: null,
    });
    expect(result.results[1]).toMatchObject({ rows: [[1]], truncated: false });
    await execute('CREATE TABLE t(n)');
    const returning = await execute(
      'INSERT INTO t VALUES(1),(2),(3),(4) RETURNING n',
      2,
    );
    expect(returning.results[0]).toMatchObject({
      rows: [[1], [2]],
      truncated: true,
      changes: 4,
    });
    expect(
      (await execute('SELECT count(*) AS n FROM t')).results[0].rows,
    ).toEqual([[4]]);
  });
  it('limits the whole response size and keeps subsequent SQL execution intact', async () => {
    const result = await execute(
      "WITH RECURSIVE n(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM n WHERE x<1000) SELECT printf('%.*c',10000,'a') AS text FROM n",
      1000,
    );
    expect(result.results[0].truncated).toBe(true);
    expect(result.results[0].rows.length).toBeLessThan(1000);
    expect(Buffer.byteLength(JSON.stringify(result))).toBeLessThanOrEqual(
      5 * 1024 * 1024,
    );
  });
  it('terminates an actual worker at the deadline, releases the project lock and audits timeout', async () => {
    const quick = new QuickTimeoutSql(store, {
      log,
    } as unknown as AuditService);
    await expect(
      quick.execute(PROJECT, { sql: 'SELECT 1', maxRows: 1 }, USER),
    ).rejects.toBeInstanceOf(RequestTimeoutException);
    expect(log).toHaveBeenLastCalledWith(
      expect.objectContaining({
        detail: expect.objectContaining({ success: false }),
      }),
    );
    expect(await service.schema(PROJECT)).toEqual({ tables: [] });
    expect((await execute('SELECT 2')).results[0].rows).toEqual([[2]]);
  });
  it('validates DTO bounds, skips comment-only statements and truncates audit SQL', async () => {
    for (const dto of [
      { sql: '', maxRows: 1 },
      { sql: 'x'.repeat(100001), maxRows: 1 },
      { sql: 'SELECT 1', maxRows: 0 },
      { sql: 'SELECT 1', maxRows: 1001 },
    ])
      await expect(service.execute(PROJECT, dto, USER)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    expect((await execute(' -- only\n /* comment */ ;')).results).toEqual([]);
    await execute('SELECT 1 -- ' + 'a'.repeat(3000));
    expect(log.mock.calls.at(-1)![0].detail.sql).toHaveLength(2000);
    const dto = Object.assign(new RuntimeSqlRequestDto(), { sql: 'SELECT 1' });
    expect((await service.execute(PROJECT, dto, USER)).results[0].rows).toEqual(
      [[1]],
    );
  });
});
