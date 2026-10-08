import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../../database/prisma.service';
import type {
  DatabaseAdapter,
  DatabaseTestSession,
} from '../adapters/database-adapter.interface';
import type { DatabaseType } from '../database-connections.constants';
import type { DatabaseCredentialsService } from '../database-credentials.service';
import {
  clampMaxRows,
  DatabaseQueryService,
  queryErrorCode,
} from './database-query.service';
import type { RawQueryResult } from './query-result';

const PROJECT = '00000000-0000-4000-8000-000000000001';
const CONNECTION = '00000000-0000-4000-8000-0000000000c1';

const row = {
  type: 'POSTGRESQL',
  host: 'db.local',
  port: 5432,
  databaseName: 'plant',
  username: 'reader',
  tlsEnabled: false,
  tlsVerifyCertificate: true,
  connectTimeoutMs: 1000,
  encryptedPassword: 'cipher',
  encryptionVersion: 1,
};

class FakeSession implements DatabaseTestSession {
  closed = false;
  constructor(
    private readonly onQuery: (
      sql: string,
      maxRows: number,
    ) => Promise<RawQueryResult>,
  ) {}
  connect = jest.fn(() => Promise.resolve());
  ping = jest.fn(() => Promise.resolve());
  query = jest.fn((sql: string, maxRows: number) => this.onQuery(sql, maxRows));
  close = jest.fn(() => {
    this.closed = true;
    return Promise.resolve();
  });
  destroy = jest.fn(() => {
    this.closed = true;
  });
  isClosed = () => this.closed;
  whenClosed = () => Promise.resolve();
}

function setup(
  onQuery: (sql: string, maxRows: number) => Promise<RawQueryResult>,
  found = true,
) {
  const sessions: FakeSession[] = [];
  const adapter = {
    type: 'POSTGRESQL',
    createSession: jest.fn(() => {
      const session = new FakeSession(onQuery);
      sessions.push(session);
      return session;
    }),
    classifyDriverError: jest.fn(() => undefined),
  } as unknown as DatabaseAdapter;
  const prisma = {
    projectDatabaseConnection: {
      findFirst: jest.fn().mockResolvedValue(found ? row : null),
    },
  } as unknown as PrismaService;
  const credentials = {
    assertAvailable: jest.fn(),
    decrypt: jest.fn(() => 'password'),
  } as unknown as DatabaseCredentialsService;
  const adapters = new Map<DatabaseType, DatabaseAdapter>([
    ['POSTGRESQL', adapter],
  ]);
  const service = new DatabaseQueryService(prisma, credentials, adapters);
  return { service, sessions, adapter };
}

const ok: RawQueryResult = {
  columns: [{ name: 'id', type: 'number' }],
  rows: [[1], [2]],
  truncated: false,
};

describe('DatabaseQueryService', () => {
  it('runs a valid query with the row cap and closes the session', async () => {
    const { service, sessions } = setup(() => Promise.resolve(ok));
    const result = await service.execute({
      projectId: PROJECT,
      connectionId: CONNECTION,
      sql: 'SELECT id FROM t;',
      maxRows: 2000,
    });
    expect(result).toMatchObject({
      success: true,
      columns: [{ key: 'id', name: 'id', type: 'number' }],
      rows: [{ id: 1 }, { id: 2 }],
      rowCount: 2,
      truncated: false,
    });
    expect(sessions[0].query).toHaveBeenCalledWith('SELECT id FROM t', 500);
    expect(sessions[0].closed).toBe(true);
  });

  it('refuses a non-SELECT before opening a session, with detail only when asked', async () => {
    const { service, adapter } = setup(() => Promise.resolve(ok));
    const designer = await service.execute({
      projectId: PROJECT,
      connectionId: CONNECTION,
      sql: 'SELECT 1; DROP TABLE t',
      includeDetail: true,
    });
    expect(designer).toMatchObject({
      success: false,
      errorCode: 'INVALID_QUERY',
      detail: 'Only one statement is allowed',
      invalidReason: 'MULTIPLE_STATEMENTS',
    });
    const runtime = await service.executeForRuntime({
      projectId: PROJECT,
      connectionId: CONNECTION,
      sql: 'DELETE FROM t',
      includeDetail: true,
    });
    expect(runtime).toMatchObject({
      success: false,
      errorCode: 'INVALID_QUERY',
    });
    expect(runtime).not.toHaveProperty('detail');
    expect(runtime).not.toHaveProperty('invalidReason');
    expect(adapter.createSession).not.toHaveBeenCalled();
  });

  it('reports a database error as QUERY_FAILED and keeps the driver message for the designer only', async () => {
    const failing = () =>
      Promise.reject(
        Object.assign(new Error('relation "t" does not exist'), {
          code: '42P01',
        }),
      );
    const { service } = setup(failing);
    await expect(
      service.execute({
        projectId: PROJECT,
        connectionId: CONNECTION,
        sql: 'SELECT * FROM t',
        includeDetail: true,
      }),
    ).resolves.toMatchObject({
      success: false,
      errorCode: 'QUERY_FAILED',
      detail: 'relation "t" does not exist',
    });
    const runtime = await service.executeForRuntime({
      projectId: PROJECT,
      connectionId: CONNECTION,
      sql: 'SELECT * FROM t',
    });
    expect(runtime).toMatchObject({
      success: false,
      errorCode: 'QUERY_FAILED',
    });
    expect(runtime).not.toHaveProperty('detail');
  });

  it('stops a query at the timeout', async () => {
    jest.useFakeTimers();
    try {
      const { service, sessions } = setup(
        () => new Promise<RawQueryResult>(() => undefined),
      );
      const pending = service.execute({
        projectId: PROJECT,
        connectionId: CONNECTION,
        sql: 'SELECT 1',
      });
      await jest.advanceTimersByTimeAsync(5_001);
      await expect(pending).resolves.toMatchObject({
        success: false,
        errorCode: 'QUERY_TIMEOUT',
      });
      expect(sessions[0].destroy).toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('limits concurrent queries per connection', async () => {
    let resolveAll!: () => void;
    const gate = new Promise<void>((resolve) => (resolveAll = resolve));
    const { service } = setup(async () => {
      await gate;
      return ok;
    });
    const input = {
      projectId: PROJECT,
      connectionId: CONNECTION,
      sql: 'SELECT 1',
    };
    const running = [
      service.execute(input),
      service.execute(input),
      service.execute(input),
    ];
    await new Promise((resolve) => setImmediate(resolve));
    await expect(service.execute(input)).resolves.toMatchObject({
      success: false,
      errorCode: 'QUERY_BUSY',
    });
    resolveAll();
    await Promise.all(running);
  });

  it('404 for a missing connection in the designer, an error code at runtime', async () => {
    const { service } = setup(() => Promise.resolve(ok), false);
    const input = {
      projectId: PROJECT,
      connectionId: CONNECTION,
      sql: 'SELECT 1',
    };
    await expect(service.execute(input)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.executeForRuntime(input)).resolves.toMatchObject({
      success: false,
      errorCode: 'CONNECTION_NOT_FOUND',
    });
  });
});

describe('helpers', () => {
  it('clamps maxRows to 1..500 with a default of 100', () => {
    expect(clampMaxRows(undefined)).toBe(100);
    expect(clampMaxRows(0)).toBe(100);
    expect(clampMaxRows(20)).toBe(20);
    expect(clampMaxRows(10_000)).toBe(500);
  });

  it('maps connection test codes to query codes', () => {
    expect(queryErrorCode('TEST_TIMEOUT', 'query')).toBe('QUERY_TIMEOUT');
    expect(queryErrorCode('CONNECTION_FAILED', 'query')).toBe('QUERY_FAILED');
    expect(queryErrorCode('CONNECTION_FAILED', 'connect')).toBe(
      'CONNECTION_FAILED',
    );
    expect(queryErrorCode('AUTH_FAILED', 'connect')).toBe('AUTH_FAILED');
  });
});
