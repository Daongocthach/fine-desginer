import {
  BadRequestException,
  ConflictException,
  HttpException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import {
  startModbusSimulator,
  type ModbusSimulator,
} from '../../../../scripts/modbus-simulator';
import { PrismaService } from '../../../database/prisma.service';
import { TagsService } from '../../tags/tags.service';
import { DatasourcesService } from '../datasources.service';
import { OpcUaClientService } from '../opc-ua-client.service';
import { TagMetadataCache } from '../tag-metadata-cache.service';
import { TagValueCollector } from '../tag-value-collector.service';
import { TagValueStore } from '../tag-value-store.service';
import { ModbusClientService } from './modbus-client.service';
import { ModbusService } from './modbus.service';

jest.mock('node-opcua', () =>
  jest
    .requireActual<typeof import('./testing/node-opcua.mock')>(
      './testing/node-opcua.mock',
    )
    .createNodeOpcuaMock(),
);

const projectA = '10000000-0000-4000-8000-00000000000a';
const datasourceId = '30000000-0000-4000-8000-000000000001';
const tagId = '40000000-0000-4000-8000-000000000001';

function datasource(port: number, extra: Record<string, unknown> = {}) {
  return {
    id: datasourceId,
    name: 'PLC Mitsubishi - Line 01',
    type: 'MODBUS_TCP',
    config: { host: '127.0.0.1', port, timeoutMs: 500, ...extra },
    _count: { tags: 0 },
  };
}

describe('ModbusService (simulator)', () => {
  let sim: ModbusSimulator;
  let client: ModbusClientService;
  let tags: Array<Record<string, unknown>>;
  let service: ModbusService;

  beforeEach(async () => {
    sim = await startModbusSimulator();
    client = new ModbusClientService(
      new ConfigService({ MODBUS_ALLOWED_HOSTS: '127.0.0.1' }),
    );
    tags = [];
    const prisma = {
      tag: {
        findMany: jest.fn(({ where }: { where: { id?: string } }) =>
          Promise.resolve(
            tags.filter((tag) => !where.id || tag.id === where.id),
          ),
        ),
      },
    };
    service = new ModbusService(prisma as unknown as PrismaService, client);
  });

  it('writes and reads a holding register directly without tag lookup', async () => {
    const ds = datasource(sim.port);
    await expect(
      service.write(ds, {
        area: 'HR',
        offset: 3,
        dataType: 'UINT16',
        value: '321',
      }),
    ).resolves.toMatchObject({ status: 'OK' });
    const result = await service.read(ds, {
      area: 'HR',
      offset: 3,
      quantity: 1,
    });
    expect(result.registers).toEqual([321]);
    expect(tags).toEqual([]);
  });

  it('writes a coil directly', async () => {
    const ds = datasource(sim.port);
    await service.write(ds, {
      area: 'CO',
      offset: 2,
      dataType: 'BOOL',
      value: '1',
    });
    expect(
      (await service.read(ds, { area: 'CO', offset: 2, quantity: 1 })).bits,
    ).toEqual([true]);
  });

  it('rejects read-only areas and invalid values before sending a write', async () => {
    const spy = jest.spyOn(client, 'write');
    const ds = datasource(sim.port);
    for (const request of [
      { area: 'IR' as const, offset: 0, dataType: 'UINT16' as const, value: 1 },
      {
        area: 'HR' as const,
        offset: 0,
        dataType: 'UINT16' as const,
        value: 65536,
      },
      {
        area: 'HR' as const,
        offset: 65535,
        dataType: 'FLOAT32' as const,
        value: 1,
      },
      {
        area: 'CO' as const,
        offset: 0,
        dataType: 'BOOL' as const,
        value: 'oops',
      },
    ])
      await expect(service.write(ds, request)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    expect(spy).not.toHaveBeenCalled();
  });

  afterEach(async () => {
    await client.onModuleDestroy();
    await sim.close();
  });

  it('only confirms TCP when there is nothing to read', async () => {
    const result = await service.test(datasource(sim.port));
    expect(result).toEqual(
      expect.objectContaining({
        status: 'TCP_OK',
        connected: true,
        supported: true,
        modbus: expect.objectContaining({
          endpointKey: `127.0.0.1:${sim.port}/1`,
          probe: null,
          tcp: expect.objectContaining({ ok: true }),
        }),
      }),
    );
    expect(result.modbus.read).toBeUndefined();
    expect(sim.requests).toHaveLength(0);
    expect(typeof result.latencyMs).toBe('number');
    expect(Date.parse(result.checkedAt)).not.toBeNaN();
  });

  it('reads the first tag as sample and decodes it', async () => {
    tags = [
      {
        id: tagId,
        name: 'Temperature',
        address: 'HR:20',
        dataType: 'FLOAT32',
        config: { modbus: { byteOrder: 'CDAB' } },
      },
    ];
    const result = await service.test(datasource(sim.port));
    expect(result.status).toBe('READ_OK');
    expect(result.modbus.probe).toEqual(
      expect.objectContaining({
        source: 'TAG',
        tagId,
        area: 'HR',
        offset: 20,
        quantity: 2,
      }),
    );
    expect(result.modbus.read).toEqual(
      expect.objectContaining({ ok: true, value: 23.5, quality: 'GOOD' }),
    );
  });

  it('reads an explicit probe range and reports PLC exceptions', async () => {
    const ok = await service.test(datasource(sim.port), {
      probe: { area: 'HR', offset: 0, quantity: 2 },
    });
    expect(ok.modbus.read?.registers).toEqual([1234, 64302]);
    await new Promise((resolve) => setTimeout(resolve, 1_050));
    const refused = await service.test(datasource(sim.port), {
      probe: { area: 'HR', offset: 5000, quantity: 1 },
    });
    expect(refused).toEqual(
      expect.objectContaining({
        status: 'MODBUS_EXCEPTION',
        connected: true,
        exceptionCode: 2,
        exceptionName: 'ILLEGAL_DATA_ADDRESS',
      }),
    );
  });

  it('separates TCP failures, config errors and host policy', async () => {
    await sim.close();
    const refused = await service.test(datasource(sim.port));
    expect(refused).toEqual(
      expect.objectContaining({
        status: 'CONNECTION_REFUSED',
        connected: false,
      }),
    );
    const invalid = await service.test({
      ...datasource(sim.port),
      id: 'other',
      config: { endpoint: 'tcp://plc.local:502' },
    });
    expect(invalid).toEqual(
      expect.objectContaining({ status: 'CONFIG_ERROR', errorField: 'host' }),
    );
    const blocked = await service.test({
      ...datasource(sim.port),
      id: 'third',
      config: { host: '10.1.2.3' },
    });
    expect(blocked.status).toBe('HOST_NOT_ALLOWED');
    sim = await startModbusSimulator();
  });

  it('limits how often one connection is tested', async () => {
    await service.test(datasource(sim.port));
    await expect(service.test(datasource(sim.port))).rejects.toBeInstanceOf(
      HttpException,
    );
  });

  it('reads raw ranges and decoded values', async () => {
    const raw = await service.read(datasource(sim.port), {
      area: 'HR',
      offset: 0,
      quantity: 3,
    });
    expect(raw).toEqual(
      expect.objectContaining({
        status: 'OK',
        registers: [1234, 64302, 65000],
        quality: 'GOOD',
      }),
    );
    const decoded = await service.read(datasource(sim.port), {
      area: 'HR',
      offset: 30,
      dataType: 'INT32',
      byteOrder: 'CDAB',
      scale: 0.01,
    });
    expect(decoded.quantity).toBe(2);
    expect(decoded.decoded).toEqual({
      rawValue: 123456,
      value: 1234.56,
      quality: 'GOOD',
    });
    const bits = await service.read(datasource(sim.port), {
      area: 'CO',
      offset: 0,
      quantity: 3,
    });
    expect(bits.bits).toEqual([true, false, true]);
    const exception = await service.read(datasource(sim.port), {
      area: 'IR',
      offset: 1500,
      quantity: 1,
    });
    expect(exception).toEqual(
      expect.objectContaining({ status: 'MODBUS_EXCEPTION', exceptionCode: 2 }),
    );
  });

  it('rejects invalid read requests before contacting the PLC', async () => {
    const ds = datasource(sim.port);
    await expect(
      service.read(ds, { area: 'HR', offset: 0, quantity: 126 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.read(ds, { area: 'CO', offset: 0, quantity: 257 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.read(ds, { area: 'HR', offset: 65535, quantity: 2 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.read(ds, { area: 'HR', offset: 0 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.read(ds, { area: 'CO', offset: 0, dataType: 'INT16' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.read(ds, {
        area: 'HR',
        offset: 0,
        dataType: 'INT16',
        byteOrder: 'CDAB',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.read(
        { ...ds, type: 'OPC_UA' },
        { area: 'HR', offset: 0, quantity: 1 },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(sim.requests).toHaveLength(0);
  });
});

describe('DatasourcesService with Modbus TCP', () => {
  const opcUaClient = {
    release: jest.fn(),
  } as unknown as OpcUaClientService;

  function setup(current?: Record<string, unknown>) {
    const create = jest.fn(({ data }: { data: Record<string, unknown> }) =>
      Promise.resolve({ id: datasourceId, ...data }),
    );
    const update = jest.fn(({ data }: { data: Record<string, unknown> }) =>
      Promise.resolve({ ...current, ...data }),
    );
    const prisma = {
      project: { findUnique: jest.fn().mockResolvedValue({ id: projectA }) },
      datasource: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(current ?? null),
        create,
        update,
      },
    };
    const modbusClient = { release: jest.fn() };
    const collector = { forget: jest.fn() };
    const store = { clear: jest.fn() };
    const service = new DatasourcesService(
      prisma as unknown as PrismaService,
      opcUaClient,
      store as unknown as TagValueStore,
      { invalidate: jest.fn() } as unknown as TagMetadataCache,
      undefined,
      modbusClient as unknown as ModbusClientService,
      collector as unknown as TagValueCollector,
    );
    return { service, prisma, create, update, modbusClient, collector, store };
  }

  it('stores a normalized config with defaults', async () => {
    const { service, create } = setup();
    await service.create(projectA, {
      name: 'PLC',
      externalId: 'plc',
      type: 'MODBUS_TCP',
      config: { host: ' 192.168.1.10 ', port: '502' },
    });
    expect(create.mock.calls[0][0].data.config).toEqual({
      configVersion: 1,
      host: '192.168.1.10',
      port: 502,
      unitId: 1,
      timeoutMs: 3000,
      pollIntervalMs: 1000,
    });
  });

  it('rejects invalid settings with the field', async () => {
    const { service } = setup();
    await expect(
      service.create(projectA, {
        name: 'PLC',
        externalId: 'plc',
        type: 'MODBUS_TCP',
        config: { host: '192.168.1.10', port: 0 },
      }),
    ).rejects.toEqual(
      expect.objectContaining({
        response: expect.objectContaining({
          code: 'MODBUS_CONFIG_INVALID',
          field: 'port',
        }),
      }),
    );
  });

  it('refuses a second connection to the same PLC endpoint', async () => {
    const { service, prisma } = setup();
    prisma.datasource.findMany.mockResolvedValue([
      {
        name: 'Other',
        type: 'MODBUS_TCP',
        config: {
          configVersion: 1,
          host: '192.168.1.10',
          port: 502,
          unitId: 1,
        },
      },
    ]);
    await expect(
      service.create(projectA, {
        name: 'PLC',
        externalId: 'plc',
        type: 'MODBUS_TCP',
        config: { host: '192.168.1.10' },
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('converts a legacy endpoint on edit and closes the old socket', async () => {
    const current = {
      id: datasourceId,
      projectId: projectA,
      name: 'PLC',
      type: 'MODBUS_TCP',
      config: { endpoint: 'tcp://192.168.1.10:502' } as Prisma.JsonValue,
    };
    const { service, update, modbusClient, collector, store } = setup(current);
    await service.update(projectA, datasourceId, { config: { unitId: 255 } });
    expect(update.mock.calls[0][0].data.config).toEqual({
      configVersion: 1,
      host: '192.168.1.10',
      port: 502,
      unitId: 255,
      timeoutMs: 3000,
      pollIntervalMs: 1000,
    });
    expect(collector.forget).toHaveBeenCalledWith(datasourceId);
    expect(modbusClient.release).toHaveBeenCalledWith(current.config);
    expect(store.clear).toHaveBeenCalledWith(datasourceId);
  });

  it('keeps the socket when only the name changes', async () => {
    const current = {
      id: datasourceId,
      projectId: projectA,
      name: 'PLC',
      type: 'MODBUS_TCP',
      config: {
        configVersion: 1,
        host: '192.168.1.10',
        port: 502,
        unitId: 1,
        timeoutMs: 3000,
        pollIntervalMs: 1000,
      },
    };
    const { service, update, modbusClient } = setup(current);
    await service.update(projectA, datasourceId, { name: 'PLC 2' });
    expect(update.mock.calls[0][0].data.config).toBeUndefined();
    expect(modbusClient.release).not.toHaveBeenCalled();
  });
});

describe('TagsService with Modbus TCP', () => {
  function setup(existingNames: string[] = []) {
    const create = jest.fn(({ data }: { data: Record<string, unknown> }) =>
      Promise.resolve({ id: tagId, ...data }),
    );
    const update = jest.fn(({ data }: { data: Record<string, unknown> }) =>
      Promise.resolve({ id: tagId, projectId: projectA, ...data }),
    );
    const prisma = {
      datasource: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: datasourceId, type: 'MODBUS_TCP' }),
      },
      tag: {
        create,
        update,
        findMany: jest
          .fn()
          .mockResolvedValue(existingNames.map((name) => ({ name }))),
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          projectId: projectA,
          datasourceId,
          name: 'Speed',
          address: 'HR:0',
          dataType: 'INT16',
          access: 'READ',
          config: { modbus: { byteOrder: 'ABCD', scale: 1, valueOffset: 0 } },
          datasource: { type: 'MODBUS_TCP' },
        }),
      },
      $transaction: jest.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    };
    const service = new TagsService(
      prisma as unknown as PrismaService,
      { invalidate: jest.fn() } as unknown as TagMetadataCache,
    );
    return { service, create, update, prisma };
  }
  const base = { projectId: projectA, datasourceId, externalId: 'x' };

  it('stores the canonical address, derived identity and decoding', async () => {
    const { service, create } = setup();
    await service.create({
      ...base,
      name: 'Temperature',
      address: 'hr:20',
      dataType: 'float32',
      unit: '°C',
      metadata: { modbus: { byteOrder: 'CDAB', scale: 0.1 } },
    });
    expect(create.mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        address: 'HR:20',
        dataType: 'FLOAT32',
        externalId: 'HR:20:FLOAT32',
        access: 'READ',
        unit: '°C',
        config: {
          modbus: {
            configVersion: 1,
            byteOrder: 'CDAB',
            scale: 0.1,
            valueOffset: 0,
          },
        },
      }),
    );
  });

  it('rejects invalid points, writable input registers and taken names', async () => {
    const { service } = setup(['temperature']);
    await expect(
      service.create({
        ...base,
        name: 'A',
        address: 'CO:1',
        dataType: 'INT16',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.create({
        ...base,
        name: 'A',
        address: 'HR:65535',
        dataType: 'INT32',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.create({
        ...base,
        name: 'A',
        address: 'IR:1',
        dataType: 'INT16',
        access: 'READ_WRITE',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.create({
        ...base,
        name: 'Temperature',
        address: 'HR:1',
        dataType: 'INT16',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('validates a whole bulk before writing anything', async () => {
    const { service, create } = setup();
    const tag = (name: string, address: string, dataType = 'INT16') => ({
      externalId: name,
      name,
      address,
      dataType,
    });
    await expect(
      service.createBulk({
        ...base,
        tags: [tag('A', 'HR:0'), tag('B', 'HR:1', 'BOOL')],
      }),
    ).rejects.toEqual(
      expect.objectContaining({
        response: expect.objectContaining({
          index: 1,
          code: 'MODBUS_TAG_INVALID',
        }),
      }),
    );
    await expect(
      service.createBulk({
        ...base,
        tags: [tag('A', 'HR:0'), tag('a', 'HR:1')],
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      service.createBulk({
        ...base,
        tags: [tag('A', 'HR:0'), tag('B', 'HR:0')],
      }),
    ).rejects.toEqual(
      expect.objectContaining({
        response: expect.objectContaining({ code: 'MODBUS_TAG_DUPLICATE' }),
      }),
    );
    expect(create).not.toHaveBeenCalled();
    await service.createBulk({
      ...base,
      tags: [tag('A', 'HR:10', 'FLOAT32'), tag('B', 'HR:12')],
    });
    expect(create).toHaveBeenCalledTimes(2);
  });

  it('revalidates the whole tag on update', async () => {
    const { service, update } = setup();
    await expect(
      service.update(tagId, { address: 'CO:0' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await service.update(tagId, {
      dataType: 'UINT32',
      metadata: { modbus: { byteOrder: 'CDAB' } },
    });
    expect(update.mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        address: 'HR:0',
        dataType: 'UINT32',
        externalId: 'HR:0:UINT32',
        config: {
          modbus: {
            configVersion: 1,
            byteOrder: 'CDAB',
            scale: 1,
            valueOffset: 0,
          },
        },
      }),
    );
  });
});
