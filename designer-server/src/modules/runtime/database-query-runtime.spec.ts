import { PrismaService } from '../../database/prisma.service';
import type { DatabaseQueryService } from '../database-connections/query/database-query.service';
import { DatasourceDrivers } from '../datasources/drivers/datasource-drivers';
import { OpcUaClientService } from '../datasources/opc-ua-client.service';
import { TagMetadataCache } from '../datasources/tag-metadata-cache.service';
import { TagValueCollector } from '../datasources/tag-value-collector.service';
import { TagValueStore } from '../datasources/tag-value-store.service';
import { TagValuesService } from '../datasources/tag-values.service';
import { RuntimeTagValuesController } from '../datasources/runtime-tag-values.controller';
import { RuntimePublicationService } from './runtime-publication.service';
import type { ReleasesService } from '../hmi/releases.service';

jest.mock('../datasources/opc-ua-client.service', () => ({
  OpcUaClientService: class {},
}));

it('reads a DATABASE_QUERY tag through published runtime and the real collector', async () => {
  const config = {
    connectionId: '10000000-0000-4000-8000-000000000001',
    sql: 'SELECT temp FROM furnace',
    keyColumn: null,
    pollIntervalMs: 60000,
  };
  const prisma = {
    project: { findUnique: jest.fn().mockResolvedValue({ status: 'RUNNING' }) },
    datasource: {
      findUnique: jest.fn().mockResolvedValue({
        projectId: 'project',
        type: 'DATABASE_QUERY',
        config,
      }),
    },
    tag: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'tag',
          datasourceId: 'ds',
          address: '/temp',
          dataType: 'Double',
          config: {},
          datasource: { type: 'DATABASE_QUERY', config },
        },
      ]),
    },
  } as unknown as PrismaService;
  const executeForRuntime = jest.fn().mockResolvedValue({
    success: true,
    columns: [{ key: 'temp', type: 'number' }],
    rows: [{ temp: '42' }],
    truncated: false,
  });
  const drivers = new DatasourceDrivers({
    database: { executeForRuntime } as unknown as DatabaseQueryService,
  });
  const store = new TagValueStore();
  const collector = new TagValueCollector(
    prisma,
    {} as OpcUaClientService,
    store,
    undefined,
    undefined,
    undefined,
    undefined,
    drivers,
  );
  const values = new TagValuesService(
    prisma,
    store,
    collector,
    new TagMetadataCache(prisma),
  );
  const active = jest
    .fn()
    .mockResolvedValue({ id: 'release', snapshot: { widgetsByScreen: {} } });
  const publication = new RuntimePublicationService(
    { active } as unknown as ReleasesService,
    prisma,
    { executeForRuntime } as unknown as DatabaseQueryService,
      {} as never,
  );
  const controller = new RuntimeTagValuesController(
    values,
    {} as never,
    publication,
  );
  try {
    const result = await controller.read('project', { tagIds: ['tag'] });
    expect(active).toHaveBeenCalledWith('project');
    expect(result.values.tag).toMatchObject({
      value: 42,
      quality: 'Good',
      datasourceId: 'ds',
    });
    expect(executeForRuntime).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project',
        connectionId: config.connectionId,
        maxRows: 500,
      }),
    );
  } finally {
    await collector.onModuleDestroy();
  }
});
