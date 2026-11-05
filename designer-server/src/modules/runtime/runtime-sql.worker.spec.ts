import { Worker } from 'node:worker_threads';
import { guardSql } from './runtime-sql-guard';
import { tokenizeSql } from './runtime-sql-tokenizer';
import {
  runtimeSqlWorker,
  type RuntimeSqlWorkerInput,
  type RuntimeSqlWorkerReply,
} from './runtime-sql.worker';

describe('runtime SQL worker Node 22 compatibility', () => {
  it('runs without setAuthorizer or array mode, preserving duplicate column values', async () => {
    const statements = tokenizeSql(
      "SELECT 1 AS n, 2 AS n; SELECT 'hidden' AS token_hash",
    ).map((entry) => ({
      statement: entry.statement,
      startLine: entry.startLine,
      ...guardSql(entry),
    }));
    const input: RuntimeSqlWorkerInput = {
      file: null,
      statements,
      maxRows: 1000,
    };
    const worker = new Worker(
      `
      const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
      DatabaseSync.prototype.setAuthorizer = undefined;
      const temporary = new DatabaseSync(':memory:');
      Object.getPrototypeOf(temporary.prepare('SELECT 1')).setReturnArrays = undefined;
      temporary.close();
      (${runtimeSqlWorker.toString()})();
    `,
      { eval: true, workerData: input },
    );
    try {
      const reply = await new Promise<RuntimeSqlWorkerReply>(
        (resolve, reject) => {
          worker.on(
            'message',
            (message: RuntimeSqlWorkerReply | { progress: number }) => {
              if ('ok' in message) resolve(message);
            },
          );
          worker.once('error', reject);
          worker.once('exit', (code) => {
            if (code) reject(new Error(`Worker exited ${code}`));
          });
        },
      );
      expect(reply.ok).toBe(true);
      if (reply.ok) {
        expect(reply.response.results[0]).toMatchObject({
          columns: ['n', 'n'],
          rows: [[1, 2]],
        });
        expect(reply.response.results[1].rows).toEqual([['••••']]);
      }
    } finally {
      await worker.terminate();
    }
  });
});
