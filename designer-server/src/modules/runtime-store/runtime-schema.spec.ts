import type { Prisma } from '@prisma/client';
import {
  migrateRuntimeSchema,
  RUNTIME_SCHEMA_VERSION,
  runtimeSchemaName,
} from './runtime-schema';

const PROJECT = '10000000-ABCD-4000-8000-000000000001';

describe('runtime schema', () => {
  it('names the schema after the project id and refuses anything else', () => {
    expect(runtimeSchemaName(PROJECT)).toBe(
      'proj_10000000abcd40008000000000000001',
    );
    expect(() => runtimeSchemaName('x"; DROP SCHEMA public; --')).toThrow(
      'Invalid project id',
    );
  });

  it('applies only the missing migrations, under a lock', async () => {
    const statements: string[] = [];
    let applied: number | null = RUNTIME_SCHEMA_VERSION;
    const mock = {
      $queryRawUnsafe: jest.fn((sql: string) =>
        Promise.resolve(
          sql.includes('max("version")') ? [{ version: applied }] : [],
        ),
      ),
      $executeRawUnsafe: jest.fn((sql: string) => {
        statements.push(sql);
        return Promise.resolve(0);
      }),
    };
    const db = mock as unknown as Prisma.TransactionClient;
    await migrateRuntimeSchema(db, PROJECT);
    expect(mock.$executeRawUnsafe).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(hashtext($1))',
      runtimeSchemaName(PROJECT),
    );
    // Up to date: only the lock, the schema and the migrations table.
    expect(statements).toHaveLength(3);

    statements.length = 0;
    applied = null;
    await migrateRuntimeSchema(db, PROJECT);
    expect(
      statements.some((sql) =>
        sql.includes('"proj_10000000abcd40008000000000000001"."users"'),
      ),
    ).toBe(true);
    expect(statements.every((sql) => !sql.includes('{s}'))).toBe(true);
    expect(mock.$executeRawUnsafe).toHaveBeenLastCalledWith(
      expect.stringContaining('_schema_migrations'),
      RUNTIME_SCHEMA_VERSION,
    );
  });
});
