import { PrismaService } from '../../database/prisma.service';
import type { DatabaseQueryService } from '../database-connections/query/database-query.service';
import type { HttpApiClient } from '../datasources/http-api/http-api.client';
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

it('reads a HTTP_API tag through published runtime and the real collector', async () => {
  const config = {
    url: 'https://factory.local/api',
    rowsPath: 'data',
    keyColumn: null,
    pollIntervalMs: 60000,
  };
  const prisma = {
    project: { findUnique: jest.fn().mockResolvedValue({ status: 'RUNNING' }) },
    datasource: {
      findUnique: jest.fn().mockResolvedValue({
        projectId: 'project',
        type: 'HTTP_API',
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
          datasource: { type: 'HTTP_API', config },
        },
      ]),
    },
  } as unknown as PrismaService;
  const execute = jest.fn().mockResolvedValue({
    success: true,
    columns: [{ key: 'temp', type: 'number' }],
    rows: [{ temp: '42' }],
    truncated: false,
  });
  const drivers = new DatasourceDrivers({
    http: { execute } as unknown as HttpApiClient,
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
    .mockResolvedValue({
      id: 'release',
      snapshot: {
        widgetsByScreen: {
          screen: [
            {
              id: 'value',
              type: 'TEXT',
              bindings: [{ tagId: 'tag', property: 'text' }],
            },
          ],
        },
      },
    });
  const publication = new RuntimePublicationService(
    { active } as unknown as ReleasesService,
    prisma,
    {} as DatabaseQueryService,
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
    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({
        url: config.url,
        rowsPath: 'data',
      }),
    );
  } finally {
    await collector.onModuleDestroy();
  }
});
