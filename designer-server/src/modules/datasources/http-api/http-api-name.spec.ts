import { ConflictException } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { DatasourcesService } from '../datasources.service';
import type { OpcUaClientService } from '../opc-ua-client.service';
import { assertHttpApiNameFree } from './http-api-name';

jest.mock('../opc-ua-client.service', () => ({ OpcUaClientService: class {} }));

describe('assertHttpApiNameFree', () => {
  const projectId = 'p';
  const existing = [{ name: 'get_products' }, { name: 'Update_Qty' }];
  const prisma = {
    datasource: { findMany: jest.fn().mockResolvedValue(existing) },
  };

  beforeEach(() => {
    prisma.datasource.findMany.mockClear();
  });

  it('allows a new name and scopes the lookup to HTTP_API of the project', async () => {
    await expect(
      assertHttpApiNameFree(prisma as never, projectId, 'get_orders'),
    ).resolves.toBeUndefined();
    expect(prisma.datasource.findMany).toHaveBeenCalledWith({
      where: { projectId, type: 'HTTP_API', id: undefined },
      select: { name: true },
    });
  });

  it('refuses a name already used, ignoring case and surrounding spaces', async () => {
    await expect(
      assertHttpApiNameFree(prisma as never, projectId, '  GET_PRODUCTS '),
    ).rejects.toThrow(new ConflictException('HTTP API "  GET_PRODUCTS " already exists'));
    await expect(
      assertHttpApiNameFree(prisma as never, projectId, 'update_qty'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('excludes the datasource being updated from the check', async () => {
    prisma.datasource.findMany.mockResolvedValueOnce([]);
    await assertHttpApiNameFree(prisma as never, projectId, 'get_products', 'ds-1');
    expect(prisma.datasource.findMany).toHaveBeenCalledWith({
      where: { projectId, type: 'HTTP_API', id: { not: 'ds-1' } },
      select: { name: true },
    });
  });
});

describe('HTTP_API create and update name conflict', () => {
  const projectId = '10000000-0000-4000-8000-000000000001';
  const config = { url: 'https://factory.local/api' };

  function serviceWith(rows: Array<{ id: string; name: string; type: string }>) {
    const prisma = {
      project: { findUnique: jest.fn().mockResolvedValue({ id: projectId }) },
      datasource: {
        findMany: jest.fn().mockImplementation(({ where }) =>
          Promise.resolve(
            rows
              .filter(
                (row) =>
                  (where.type === undefined || row.type === where.type) &&
                  (!where.id || where.id.not !== row.id),
              )
              .map((row) => ({ name: row.name, type: row.type, config })),
          ),
        ),
        findFirst: jest.fn().mockResolvedValue({
          id: 'ds-2',
          projectId,
          name: 'second',
          type: 'HTTP_API',
          config,
        }),
        update: jest.fn(),
        create: jest.fn(),
      },
    };
    const service = new DatasourcesService(
      prisma as unknown as PrismaService,
      {} as OpcUaClientService,
    );
    return { service, prisma };
  }

  it('refuses a second HTTP API with the same name on create', async () => {
    const { service, prisma } = serviceWith([
      { id: 'ds-1', name: 'first', type: 'HTTP_API' },
    ]);
    await expect(
      service.create(projectId, {
        name: 'first',
        externalId: 'first',
        type: 'HTTP_API',
        config,
      }),
    ).rejects.toThrow('HTTP API "first" already exists');
    expect(prisma.datasource.create).not.toHaveBeenCalled();
  });

  it('refuses renaming an HTTP API to a name another one has on update', async () => {
    const { service, prisma } = serviceWith([
      { id: 'ds-1', name: 'first', type: 'HTTP_API' },
      { id: 'ds-2', name: 'second', type: 'HTTP_API' },
    ]);
    await expect(
      service.update(projectId, 'ds-2', { name: 'first' } as never),
    ).rejects.toThrow('HTTP API "first" already exists');
    expect(prisma.datasource.update).not.toHaveBeenCalled();
  });

  it('keeps the generic conflict for a name used by another connection type', async () => {
    const { service } = serviceWith([
      { id: 'ds-1', name: 'plc', type: 'MODBUS_TCP' },
    ]);
    await expect(
      service.create(projectId, {
        name: 'plc',
        externalId: 'plc',
        type: 'HTTP_API',
        config,
      }),
    ).rejects.toThrow('Connection name already exists');
  });
});
