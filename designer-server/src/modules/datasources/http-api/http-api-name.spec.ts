import { ConflictException } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { DatasourcesService } from '../datasources.service';
import type { OpcUaClientService } from '../opc-ua-client.service';
import { assertHttpApiNameFree } from './http-api-name';

jest.mock('../opc-ua-client.service', () => ({ OpcUaClientService: class {} }));

describe('assertHttpApiNameFree', () => {
  const connections = [
    { name: 'get_products', type: 'HTTP_API' },
    { name: 'Update_Qty', type: 'HTTP_API' },
    { name: 'plc', type: 'MODBUS_TCP' },
  ];

  it('allows a new HTTP API name', () => {
    expect(() =>
      assertHttpApiNameFree(connections, 'HTTP_API', 'get_orders'),
    ).not.toThrow();
  });

  it('refuses a name another HTTP API uses, ignoring case and spaces', () => {
    expect(() =>
      assertHttpApiNameFree(connections, 'HTTP_API', '  GET_PRODUCTS '),
    ).toThrow(
      new ConflictException('HTTP API "  GET_PRODUCTS " already exists'),
    );
    expect(() =>
      assertHttpApiNameFree(connections, 'HTTP_API', 'update_qty'),
    ).toThrow(ConflictException);
  });

  it('does not decide for other connection types', () => {
    expect(() =>
      assertHttpApiNameFree(connections, 'MODBUS_TCP', 'get_products'),
    ).not.toThrow();
  });
});

describe('HTTP_API create and update name conflict', () => {
  const projectId = '10000000-0000-4000-8000-000000000001';
  const config = { url: 'https://factory.local/api' };

  function serviceWith(
    rows: Array<{ id: string; name: string; type: string }>,
  ) {
    const prisma = {
      project: { findUnique: jest.fn().mockResolvedValue({ id: projectId }) },
      datasource: {
        findMany: jest
          .fn()
          .mockImplementation(({ where }) =>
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
