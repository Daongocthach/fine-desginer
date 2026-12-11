import { ConflictException, NotFoundException } from '@nestjs/common';
import {
  PROJECT_CONFIG_TOOLS,
  type ConfigTool,
  type ConfigToolContext,
  type ConfigToolDeps,
} from './index';

const PROJECT_ID = '11111111-1111-4111-8111-111111111111';
const CONN_ID = '77777777-7777-4777-8777-777777777777';

const ctx: ConfigToolContext = {
  projectId: PROJECT_ID,
  tokenId: 'tok-1',
  user: {
    id: 'user-1',
    username: 'engineer',
    role: 'ENGINEER',
    sessionId: 'sess-1',
  },
};

function tool(name: string): ConfigTool {
  const found = PROJECT_CONFIG_TOOLS.find((item) => item.name === name);
  if (!found) throw new Error(`Tool not found: ${name}`);
  return found;
}

function makeDeps() {
  const deps = {
    prisma: {
      datasource: { findMany: jest.fn().mockResolvedValue([]) },
      $queryRaw: jest.fn().mockResolvedValue([]),
    },
    localization: {
      getLanguages: jest.fn().mockResolvedValue([{ locale: 'vi' }]),
      getGlossary: jest.fn().mockResolvedValue([
        { key: 'pump', texts: { vi: 'Bơm', en: 'Pump' } },
        { key: 'tank', texts: { vi: 'Bồn' } },
      ]),
      putGlossary: jest.fn().mockResolvedValue([]),
    },
    databaseConnections: {
      remove: jest.fn().mockResolvedValue({ id: CONN_ID }),
    },
    runtimeData: {
      info: jest.fn().mockResolvedValue({
        tables: [{ name: 'recipes', rowCount: 2 }],
      }),
    },
    runtimeDataEdit: { deleteRow: jest.fn().mockResolvedValue(undefined) },
  };
  return { mocks: deps, deps: deps as unknown as ConfigToolDeps };
}

describe('project config delete tools', () => {
  it('delete_glossary_terms keeps other terms and drops texts of removed languages', async () => {
    const { mocks, deps } = makeDeps();
    const result = await tool('delete_glossary_terms').run(
      ctx,
      { projectId: PROJECT_ID, keys: ['pump', 'missing'] },
      deps,
    );
    expect(result).toEqual({
      deleted: ['pump'],
      notFound: ['missing'],
      total: 1,
    });
    expect(mocks.localization.putGlossary).toHaveBeenCalledWith(PROJECT_ID, {
      terms: [{ key: 'tank', texts: { vi: 'Bồn' } }],
    });
  });

  it('delete_glossary_terms writes nothing when no key matches', async () => {
    const { mocks, deps } = makeDeps();
    await tool('delete_glossary_terms').run(
      ctx,
      { projectId: PROJECT_ID, keys: ['missing'] },
      deps,
    );
    expect(mocks.localization.putGlossary).not.toHaveBeenCalled();
  });

  it('upsert_glossary_terms no longer fails on texts of a removed language', async () => {
    const { mocks, deps } = makeDeps();
    mocks.localization.putGlossary.mockImplementation(
      async (_pid: string, dto: { terms: unknown[] }) => dto.terms,
    );
    await tool('upsert_glossary_terms').run(
      ctx,
      {
        projectId: PROJECT_ID,
        terms: [{ key: 'valve', texts: { vi: 'Van' } }],
      },
      deps,
    );
    expect(mocks.localization.putGlossary).toHaveBeenCalledWith(PROJECT_ID, {
      terms: [
        { key: 'pump', texts: { vi: 'Bơm' } },
        { key: 'tank', texts: { vi: 'Bồn' } },
        { key: 'valve', texts: { vi: 'Van' } },
      ],
    });
  });

  it('delete_database_connection refuses while used unless forced', async () => {
    const { mocks, deps } = makeDeps();
    mocks.prisma.datasource.findMany.mockResolvedValue([
      { id: 'ds-1', name: 'SQL feed' },
    ]);
    mocks.prisma.$queryRaw.mockResolvedValue([{ id: 's-1', name: 'Report' }]);
    const args = { projectId: PROJECT_ID, connectionId: CONN_ID };
    await expect(
      tool('delete_database_connection').run(ctx, args, deps),
    ).rejects.toThrow(ConflictException);
    expect(mocks.databaseConnections.remove).not.toHaveBeenCalled();

    await expect(
      tool('delete_database_connection').run(
        ctx,
        { ...args, force: true },
        deps,
      ),
    ).resolves.toEqual({ id: CONN_ID });
    expect(mocks.databaseConnections.remove).toHaveBeenCalledWith(
      PROJECT_ID,
      CONN_ID,
    );
  });

  it('delete_database_connection deletes an unused connection', async () => {
    const { mocks, deps } = makeDeps();
    await tool('delete_database_connection').run(
      ctx,
      { projectId: PROJECT_ID, connectionId: CONN_ID },
      deps,
    );
    expect(mocks.databaseConnections.remove).toHaveBeenCalled();
  });

  it('delete_runtime_rows reports rows that were not found', async () => {
    const { mocks, deps } = makeDeps();
    mocks.runtimeDataEdit.deleteRow
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new NotFoundException('Runtime row not found'));
    const result = await tool('delete_runtime_rows').run(
      ctx,
      { projectId: PROJECT_ID, table: 'recipes', rowIds: [1, 7] },
      deps,
    );
    expect(result).toEqual({ table: 'recipes', deleted: [1], notFound: [7] });
    await expect(
      tool('delete_runtime_rows').run(
        ctx,
        { projectId: PROJECT_ID, table: 'recipes', rowIds: [0] },
        deps,
      ),
    ).rejects.toThrow('rowIds');
    await expect(
      tool('delete_runtime_rows').run(
        ctx,
        { projectId: PROJECT_ID, table: 'missing', rowIds: [1] },
        deps,
      ),
    ).rejects.toThrow(NotFoundException);
  });
});
