import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../database/prisma.service';
import type {
  DatabaseQueryOutcome,
  DatabaseQueryService,
} from '../database-connections/query/database-query.service';
import type { ReleasesService } from '../hmi/releases.service';
import { RuntimeAccessService } from './runtime-access.service';
import type { RuntimeViewer } from './runtime-viewer.interface';
import { dataTableScope } from './widget-access';

const PROJECT = '00000000-0000-4000-8000-000000000001';
const CONNECTION = '00000000-0000-4000-8000-0000000000c1';
const TABLE = '00000000-0000-4000-8000-0000000000d1';
const HIDDEN_TABLE = '00000000-0000-4000-8000-0000000000d2';
const OPERATOR = '00000000-0000-4000-8000-0000000000a1';

const snapshot = {
  screens: [{ id: 'screen', width: 100, height: 100 }],
  widgetsByScreen: {
    screen: [
      {
        id: TABLE,
        type: 'DATA_TABLE',
        config: {
          dataConnectionId: CONNECTION,
          dataQuery: 'SELECT 1',
          dataMaxRows: 50,
        },
        bindings: [],
        actions: [],
      },
      {
        id: HIDDEN_TABLE,
        type: 'DATA_TABLE',
        config: {
          dataConnectionId: CONNECTION,
          dataQuery: 'SELECT secret FROM t',
          access: { allowedRoleIds: [OPERATOR] },
        },
        bindings: [],
        actions: [],
      },
    ],
  },
};

const outcome: DatabaseQueryOutcome = {
  success: true,
  columns: [{ key: 'a', name: 'a' }],
  rows: [{ a: 1 }],
  rowCount: 1,
  truncated: false,
  durationMs: 3,
  executedAt: '2026-10-07T00:00:00.000Z',
  detail: 'never sent to runtime viewers',
  invalidReason: 'NOT_SELECT',
  invalidToken: 'never sent either',
};

function setup(release = { id: 'release', snapshot }) {
  const releases = {
    active: jest.fn().mockResolvedValue(release),
  } as unknown as ReleasesService;
  const executeForRuntime = jest.fn().mockResolvedValue(outcome);
  const queries = { executeForRuntime } as unknown as DatabaseQueryService;
  const access = new RuntimeAccessService(
    releases,
    {} as PrismaService,
    queries,
  );
  return { access, executeForRuntime, releases };
}

const viewer = (roleId: string | null, unrestricted = false) =>
  ({ projectId: PROJECT, roleId, unrestricted }) as unknown as RuntimeViewer;

describe('dataTableScope', () => {
  it('reads the connection and query of a DATA_TABLE only', () => {
    expect(
      dataTableScope({
        type: 'DATA_TABLE',
        config: {
          dataConnectionId: CONNECTION,
          dataQuery: 'SELECT 1',
          dataMaxRows: 20,
        },
      }),
    ).toEqual({ connectionId: CONNECTION, query: 'SELECT 1', maxRows: 20 });
    expect(
      dataTableScope({
        type: 'TAG_TABLE',
        config: { dataConnectionId: CONNECTION, dataQuery: 'SELECT 1' },
      }),
    ).toBeUndefined();
    expect(
      dataTableScope({
        type: 'DATA_TABLE',
        config: { dataConnectionId: 'nope', dataQuery: 'SELECT 1' },
      }),
    ).toBeUndefined();
    expect(
      dataTableScope({
        type: 'DATA_TABLE',
        config: { dataConnectionId: CONNECTION, dataQuery: '  ' },
      }),
    ).toBeUndefined();
  });
});

describe('RuntimeAccessService.dataTable', () => {
  afterEach(() => jest.useRealTimers());

  it('runs the query stored in the release and never returns the database message', async () => {
    const { access, executeForRuntime } = setup();
    const result = await access.dataTable(viewer(null), TABLE);
    expect(executeForRuntime).toHaveBeenCalledWith({
      projectId: PROJECT,
      connectionId: CONNECTION,
      sql: 'SELECT 1',
      maxRows: 50,
    });
    expect(result).toMatchObject({ success: true, rows: [{ a: 1 }] });
    expect(result).not.toHaveProperty('detail');
    expect(result).not.toHaveProperty('invalidReason');
    expect(result).not.toHaveProperty('invalidToken');
    expect(result.fetchedAt).toEqual(expect.any(String));
  });

  it('hides tables the role may not see and unknown widgets', async () => {
    const { access, executeForRuntime } = setup();
    await expect(
      access.dataTable(viewer(null), HIDDEN_TABLE),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      access.dataTable(viewer(null), '00000000-0000-4000-8000-0000000000ff'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(executeForRuntime).not.toHaveBeenCalled();
    await expect(
      access.dataTable(viewer(OPERATOR), HIDDEN_TABLE),
    ).resolves.toMatchObject({ success: true });
    await expect(
      access.dataTable(viewer(null, true), HIDDEN_TABLE),
    ).resolves.toMatchObject({ success: true });
  });

  it('shares one query between concurrent and repeated requests until the cache expires', async () => {
    jest.useFakeTimers({ now: 1_000_000 });
    const { access, executeForRuntime } = setup();
    await Promise.all([
      access.dataTable(viewer(null), TABLE),
      access.dataTable(viewer(null), TABLE),
      access.dataTable(viewer(OPERATOR), TABLE),
    ]);
    expect(executeForRuntime).toHaveBeenCalledTimes(1);
    jest.setSystemTime(1_000_000 + 4_000);
    await access.dataTable(viewer(null), TABLE);
    expect(executeForRuntime).toHaveBeenCalledTimes(1);
    jest.setSystemTime(1_000_000 + 6_000);
    await access.dataTable(viewer(null), TABLE);
    expect(executeForRuntime).toHaveBeenCalledTimes(2);
  });

  it('does not run a second query while a slow one is still pending, and starts the TTL when it settles', async () => {
    jest.useFakeTimers({ now: 1_000_000 });
    const { access, executeForRuntime } = setup();
    let resolve!: (value: DatabaseQueryOutcome) => void;
    executeForRuntime.mockImplementationOnce(
      () => new Promise<DatabaseQueryOutcome>((r) => (resolve = r)),
    );
    const flush = async () => {
      for (let i = 0; i < 10; i++) await Promise.resolve();
    };
    const first = access.dataTable(viewer(null), TABLE);
    await flush();
    jest.setSystemTime(1_000_000 + 5_001);
    const second = access.dataTable(viewer(null), TABLE);
    await flush();
    expect(executeForRuntime).toHaveBeenCalledTimes(1);

    jest.setSystemTime(1_000_000 + 8_000);
    resolve(outcome);
    await Promise.all([first, second]);
    jest.setSystemTime(1_000_000 + 12_000);
    await access.dataTable(viewer(null), TABLE);
    expect(executeForRuntime).toHaveBeenCalledTimes(1);
    jest.setSystemTime(1_000_000 + 13_001);
    await access.dataTable(viewer(null), TABLE);
    expect(executeForRuntime).toHaveBeenCalledTimes(2);
  });

  it('does not cache unexpected errors', async () => {
    const { access, executeForRuntime } = setup();
    executeForRuntime.mockRejectedValueOnce(
      new Error('credentials unavailable'),
    );
    await expect(access.dataTable(viewer(null), TABLE)).rejects.toThrow(
      'credentials unavailable',
    );
    await expect(access.dataTable(viewer(null), TABLE)).resolves.toMatchObject({
      success: true,
    });
    expect(executeForRuntime).toHaveBeenCalledTimes(2);
  });
});
