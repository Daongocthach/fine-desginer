import { PrismaService } from '../../../database/prisma.service';
import { DatasourcesService } from '../datasources.service';
import type { OpcUaClientService } from '../opc-ua-client.service';
import { DatasourceDrivers } from '../drivers/datasource-drivers';

jest.mock('../opc-ua-client.service', () => ({ OpcUaClientService: class {} }));

it('normalizes HTTP_API CRUD without a database connection and returns ordinary headers intact', async () => {
  const config = {
    url: 'https://factory.local/api',
    headers: { Authorization: 'Bearer example' },
  };
  const prisma = {
    project: { findUnique: jest.fn().mockResolvedValue({ id: 'p' }) },
    datasource: {
      findMany: jest.fn().mockResolvedValue([]),
      create: jest
        .fn()
        .mockImplementation(({ data }) => ({ id: 'ds', ...data })),
    },
  };
  const service = new DatasourcesService(
    prisma as unknown as PrismaService,
    {} as OpcUaClientService,
  );
  const result = await service.create('p', {
    name: 'api',
    externalId: 'api',
    type: 'HTTP_API',
    config,
  });
  expect(prisma.datasource.create).toHaveBeenCalledWith({
    data: expect.objectContaining({
      type: 'HTTP_API',
      config: expect.objectContaining({
        pollIntervalMs: 5000,
        headers: config.headers,
      }),
    }),
  });
  expect(result.config).toMatchObject({ headers: config.headers });
  prisma.datasource.findMany.mockResolvedValue([result] as never);
  expect((await service.findAll('p'))[0].config).toMatchObject({
    headers: config.headers,
  });
});
it('registers HTTP_API live by default and supports ENABLED_DRIVERS=http', () => {
  const all = new DatasourceDrivers();
  expect(all.for('HTTP_API')).toMatchObject({
    id: 'http',
    live: true,
    configHasSecrets: false,
  });
  expect(all.for('HTTP_API')?.write).toBeUndefined();
  expect(
    new DatasourceDrivers({ enabled: ['http'] }).for('HTTP_API'),
  ).toBeDefined();
  expect(new DatasourceDrivers({ enabled: [] }).isDisabled('HTTP_API')).toBe(
    true,
  );
});
