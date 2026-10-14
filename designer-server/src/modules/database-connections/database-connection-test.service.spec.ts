import type {
  DatabaseAdapter,
  DatabaseTestSession,
} from './adapters/database-adapter.interface';
import { DatabaseConnectionTestService } from './database-connection-test.service';
import type { DatabaseType } from './database-connections.constants';
import type { ResolvedDatabaseConfig } from './database-connection-config.utils';
import { TestConcurrencyLimiter } from './test-concurrency-limiter';

const PROJECT = '00000000-0000-4000-8000-000000000001';

const config: ResolvedDatabaseConfig = {
  type: 'POSTGRESQL',
  host: 'db.local',
  port: 5432,
  databaseName: '',
  username: 'reader',
  password: 'secret',
  tlsEnabled: false,
  tlsVerifyCertificate: true,
  connectTimeoutMs: 1000,
};

class FakeSession implements DatabaseTestSession {
  closed = false;
  constructor(
    readonly databaseName: string,
    private readonly behaviour: (databaseName: string) => Promise<unknown[][]>,
  ) {}
  connect = jest.fn(async () => {
    await this.behaviour(this.databaseName);
  });
  ping = jest.fn(() => Promise.resolve());
  query = jest.fn(async () => ({
    columns: [{ name: 'name' }],
    rows: await this.behaviour(this.databaseName),
    truncated: false,
  }));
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
  behaviour: (databaseName: string) => Promise<unknown[][]>,
  bootstrapDatabases: string[] = ['postgres', 'template1'],
) {
  const sessions: FakeSession[] = [];
  const adapter = {
    type: 'POSTGRESQL',
    bootstrapDatabases,
    listDatabasesSql: 'SELECT datname FROM pg_database',
    createSession: jest.fn((resolved: ResolvedDatabaseConfig) => {
      const session = new FakeSession(resolved.databaseName, behaviour);
      sessions.push(session);
      return session;
    }),
    classifyDriverError: jest.fn((error: { code?: string }) =>
      error.code === '3D000'
        ? 'DATABASE_NOT_FOUND'
        : error.code === '28P01'
          ? 'AUTH_FAILED'
          : undefined,
    ),
  } as unknown as DatabaseAdapter;
  const service = new DatabaseConnectionTestService(
    new TestConcurrencyLimiter(),
    new Map<DatabaseType, DatabaseAdapter>([['POSTGRESQL', adapter]]),
  );
  return { service, sessions };
}

const missing = () =>
  Promise.reject(Object.assign(new Error('no db'), { code: '3D000' }));

describe('DatabaseConnectionTestService.listDatabases', () => {
  it('returns the names of the first column and closes the session', async () => {
    const { service, sessions } = setup(() =>
      Promise.resolve([['mes'], ['scada'], [null]]),
    );

    const result = await service.listDatabases({
      projectId: PROJECT,
      mode: 'draft',
      config,
    });

    expect(result).toMatchObject({ success: true, databases: ['mes', 'scada'] });
    expect(sessions.map((s) => s.databaseName)).toEqual(['postgres']);
    expect(sessions[0].closed).toBe(true);
  });

  it('tries the chosen database first, then the bootstrap databases when one is missing', async () => {
    const { service, sessions } = setup((name) =>
      name === 'template1' ? Promise.resolve([['mes']]) : missing(),
    );

    const result = await service.listDatabases({
      projectId: PROJECT,
      mode: 'saved',
      config: { ...config, databaseName: 'old_db' },
    });

    expect(result).toMatchObject({ success: true, databases: ['mes'] });
    expect(sessions.map((s) => s.databaseName)).toEqual([
      'old_db',
      'postgres',
      'template1',
    ]);
  });

  it('stops at the first error that is not a missing database', async () => {
    const { service, sessions } = setup(() =>
      Promise.reject(Object.assign(new Error('auth'), { code: '28P01' })),
    );

    const result = await service.listDatabases({
      projectId: PROJECT,
      mode: 'draft',
      config,
    });

    expect(result).toMatchObject({
      success: false,
      databases: [],
      errorCode: 'AUTH_FAILED',
    });
    expect(sessions).toHaveLength(1);
  });

  it('reports DATABASE_NOT_FOUND when no candidate can be opened', async () => {
    const { service } = setup(missing);

    const result = await service.listDatabases({
      projectId: PROJECT,
      mode: 'draft',
      config,
    });

    expect(result).toMatchObject({
      success: false,
      errorCode: 'DATABASE_NOT_FOUND',
    });
  });

  it('logs in without a database when the adapter allows it (MySQL)', async () => {
    const { service, sessions } = setup(() => Promise.resolve([['plant']]), ['']);

    await service.listDatabases({ projectId: PROJECT, mode: 'draft', config });

    expect(sessions.map((s) => s.databaseName)).toEqual(['']);
  });
});
