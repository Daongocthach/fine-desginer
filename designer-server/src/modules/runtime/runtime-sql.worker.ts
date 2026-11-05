import type {
  RuntimeSqlResponseDto,
  RuntimeSqlResultDto,
} from './dto/runtime-sql.dto';
import type { SqlStatement } from './runtime-sql-tokenizer';
export interface RuntimeSqlWorkerInput {
  file: string | null;
  statements: Array<
    Pick<SqlStatement, 'statement' | 'startLine'> & {
      writes: boolean;
      dml: string | null;
      ddl: boolean;
    }
  >;
  maxRows: number;
}
export type RuntimeSqlWorkerReply =
  | { ok: true; response: RuntimeSqlResponseDto }
  | {
      ok: false;
      code: 'RUNTIME_SQL_ERROR' | 'RUNTIME_SQL_FORBIDDEN';
      details: { statementIndex: number; startLine: number; message: string };
    };

/** Self-contained function serialized into a worker. No TS loader/dev dependency
 * or copied .js asset is needed in either Nest's production build or Jest. */
export function runtimeSqlWorker(): void {
  const { parentPort, workerData } = process.getBuiltinModule(
    'node:worker_threads',
  ) as typeof import('node:worker_threads');
  const { DatabaseSync, constants } = process.getBuiltinModule(
    'node:sqlite',
  ) as typeof import('node:sqlite');
  const input = workerData as RuntimeSqlWorkerInput;
  const started = performance.now();
  let db: InstanceType<typeof DatabaseSync> | undefined;
  let index = 0,
    transaction = false,
    forbidden = false,
    currentDdl = false;
  const readPragmas = new Set([
    'table_info',
    'table_xinfo',
    'table_list',
    'index_list',
    'index_info',
    'foreign_key_list',
  ]);
  const secret = /(^|_)hash$/i;
  const results: RuntimeSqlResultDto[] = [];
  const budget = 5 * 1024 * 1024;
  // Reserve every statement's fixed envelope before allocating row payloads.
  let bytes =
    128 +
    input.statements.reduce(
      (size, entry, index) =>
        size +
        Buffer.byteLength(
          JSON.stringify({
            index,
            startLine: entry.startLine,
            statement: entry.statement,
            columns: [],
            rows: [],
            truncated: false,
            changes: null,
            lastInsertRowid: null,
            durationMs: 0,
          }),
        ) +
        64,
      0,
    );
  let reply: RuntimeSqlWorkerReply;
  const messageOf = (error: unknown) =>
    error && typeof error === 'object' && 'message' in error
      ? String(error.message)
      : 'SQLite execution failed';
  try {
    db = new DatabaseSync(input.file ?? ':memory:');
    if (typeof db.function === 'function') {
      const crypto =
        (typeof process.getBuiltinModule === 'function' &&
          (process.getBuiltinModule(
            'node:crypto',
          ) as typeof import('node:crypto'))) ||
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        require('node:crypto');
      db.function('hash_password', (text: unknown) => {
        if (text === null || text === undefined) return null;
        const salt = crypto.randomBytes(16);
        const hash = crypto.scryptSync(String(text), salt, 64);
        return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
      });
    }
    db.exec(
      'PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON; BEGIN IMMEDIATE',
    );
    transaction = true;
    // setAuthorizer is absent on Node 22: tokenizer guard is always mandatory.
    if (typeof db.setAuthorizer === 'function') {
      const denied = new Set([
        constants.SQLITE_ATTACH,
        constants.SQLITE_DETACH,
        constants.SQLITE_TRANSACTION,
        constants.SQLITE_SAVEPOINT,
      ]);
      const writes = new Set([
        constants.SQLITE_INSERT,
        constants.SQLITE_UPDATE,
        constants.SQLITE_DELETE,
      ]);
      db.setAuthorizer((action, a, b) => {
        if (
          denied.has(action) ||
          (action === constants.SQLITE_FUNCTION &&
            b?.toLowerCase() === 'load_extension') ||
          (action === constants.SQLITE_PRAGMA &&
            !readPragmas.has(a?.toLowerCase() ?? '')) ||
          (writes.has(action) &&
            a?.toLowerCase().startsWith('sqlite_') &&
            !currentDdl)
        ) {
          forbidden = true;
          return constants.SQLITE_DENY;
        }
        return constants.SQLITE_OK;
      });
    }
    for (index = 0; index < input.statements.length; index++) {
      const entry = input.statements[index];
      parentPort!.postMessage({ progress: index });
      const begin = performance.now();
      // Internal metadata writes are necessary for legitimate DDL. Explicit
      // sqlite_* write targets in DDL/trigger bodies were already rejected.
      currentDdl = entry.ddl;
      let statement = db.prepare(entry.statement);
      statement.setReadBigInts(true);
      const metadata = statement.columns();
      const columns = metadata.map((c) => c.name);
      const masks = metadata.map(
        (c) =>
          secret.test(c.name) || Boolean(c.column && secret.test(c.column)),
      );
      const result: RuntimeSqlResultDto = {
        index,
        startLine: entry.startLine,
        statement: entry.statement,
        columns,
        rows: [],
        truncated: false,
        changes: null,
        lastInsertRowid: null,
        durationMs: 0,
      };
      const columnBytes = Buffer.byteLength(JSON.stringify(columns)) - 2;
      // Preserve column metadata. If later headers need space, evict prior
      // rows rather than exceed the global response cap or lose column names.
      for (
        let previous = results.length - 1;
        bytes + columnBytes > budget && previous >= 0;
        previous--
      ) {
        const earlier = results[previous];
        while (earlier.rows.length && bytes + columnBytes > budget) {
          bytes -= Buffer.byteLength(JSON.stringify(earlier.rows.pop())) + 1;
          earlier.truncated = true;
        }
      }
      if (bytes + columnBytes > budget)
        throw new Error(
          'Result column metadata exceeds the 5 MB response limit',
        );
      bytes += columnBytes;
      if (!columns.length) {
        const info = statement.run();
        // Only DML reports changes, not the last change count left by preceding SQL.
        if (entry.dml) {
          result.changes = Number(info.changes);
          result.lastInsertRowid = ['INSERT', 'REPLACE'].includes(
            entry.dml ?? '',
          )
            ? Number(info.lastInsertRowid)
            : null;
        }
      } else {
        const arrays = typeof statement.setReturnArrays === 'function';
        let keys = columns;
        if (arrays) statement.setReturnArrays(true);
        else if (
          new Set(columns).size !== columns.length &&
          !entry.writes &&
          /^\s*(SELECT|WITH|VALUES)\b/i.test(entry.statement)
        ) {
          // Without array mode, duplicate aliases would overwrite object cells.
          // SQLite gives subquery columns unique names without changing values.
          statement = db.prepare(`SELECT * FROM (${entry.statement})`);
          statement.setReadBigInts(true);
          keys = statement.columns().map((c) => c.name);
        }
        const iterator = statement.iterate();
        try {
          for (const raw of iterator) {
            if (result.rows.length >= input.maxRows) {
              result.truncated = true;
              if (entry.dml) continue;
              break;
            }
            const row = columns.map((_name, at) => {
              const value = arrays
                ? (raw as unknown as unknown[])[at]
                : raw[keys[at]];
              if (value === null) return null;
              if (masks[at]) return '••••';
              if (value instanceof Uint8Array)
                return `<blob ${value.byteLength} bytes>`;
              if (typeof value === 'bigint')
                return value <= BigInt(Number.MAX_SAFE_INTEGER) &&
                  value >= BigInt(Number.MIN_SAFE_INTEGER)
                  ? Number(value)
                  : String(value);
              if (typeof value === 'string') return value.slice(0, 10_000);
              return value;
            });
            const size = Buffer.byteLength(JSON.stringify(row)) + 1;
            if (bytes + size > budget) {
              result.truncated = true;
              if (entry.dml) continue;
              break;
            }
            bytes += size;
            result.rows.push(row);
          }
        } finally {
          iterator.return?.();
        }
        // RETURNING also has changes/rowid after its cursor has completed.
        if (entry.dml) {
          result.changes = Number(db.prepare('SELECT changes() AS n').get()!.n);
          result.lastInsertRowid = ['INSERT', 'REPLACE'].includes(
            entry.dml ?? '',
          )
            ? Number(db.prepare('SELECT last_insert_rowid() AS n').get()!.n)
            : null;
        }
      }
      result.durationMs = performance.now() - begin;
      results.push(result);
    }
    if (typeof db.setAuthorizer === 'function') db.setAuthorizer(null);
    db.exec('COMMIT');
    transaction = false;
    reply = {
      ok: true,
      response: { durationMs: performance.now() - started, results },
    };
  } catch (error) {
    if (db && typeof db.setAuthorizer === 'function') db.setAuthorizer(null);
    if (db && transaction) {
      try {
        db.exec('ROLLBACK');
      } catch {
        /* Closing also releases/rolls back. */
      }
    }
    reply = {
      ok: false,
      code: forbidden ? 'RUNTIME_SQL_FORBIDDEN' : 'RUNTIME_SQL_ERROR',
      details: {
        statementIndex: Math.min(
          index,
          Math.max(0, input.statements.length - 1),
        ),
        startLine:
          input.statements[Math.min(index, input.statements.length - 1)]
            ?.startLine ?? 1,
        message: messageOf(error),
      },
    };
  } finally {
    db?.close();
  }
  // Connection/transaction is closed before the service releases its project lock.
  parentPort!.postMessage(reply);
}
