import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { DatasourceDiagnosticsService } from '../datasource-diagnostics.service';
import { DatasourcesService } from '../datasources.service';
import { InternalVariableStore } from '../internal/internal-variable-store.service';
import { ModbusClientService } from '../modbus/modbus-client.service';
import { ModbusError } from '../modbus/modbus-errors';
import { mqttReconnectDelay } from '../mqtt/mqtt-client.service';
import { normalizeMqttConfig } from '../mqtt/mqtt-config';
import { decodeMqttMessage } from '../mqtt/mqtt-payload';
import { OpcUaClientService } from '../opc-ua-client.service';
import { TagValueCollector } from '../tag-value-collector.service';
import { TagValueStore } from '../tag-value-store.service';
import { TagWriteService } from '../tag-write.service';
import { isLiveDatasourceType, tagValueKey } from '../tag-value-key';
import { DatasourceDrivers, STATIC_DRIVERS } from './datasource-drivers';

jest.mock('node-opcua', () =>
  jest
    .requireActual<typeof import('../modbus/testing/node-opcua.mock')>(
      '../modbus/testing/node-opcua.mock',
    )
    .createNodeOpcuaMock(),
);

const modbusDatasource = {
  type: 'MODBUS_TCP',
  config: { host: '127.0.0.1', port: 502, unitId: 1 },
};

function holdingTag(id: string, offset: number, dataType = 'INT16') {
  return {
    id,
    address: `HR:${offset}`,
    dataType,
    config: {},
    access: 'READ_WRITE',
    datasourceId: 'ds',
    datasource: modbusDatasource,
    project: { status: 'STOPPED' },
  };
}

describe('Driver registry', () => {
  it('switches off optional drivers and keeps internal variables', () => {
    const drivers = new DatasourceDrivers({ enabled: ['modbus'] });
    expect(drivers.for('MODBUS_RTU')).toBeDefined();
    expect(drivers.for('MQTT')).toBeUndefined();
    expect(drivers.isDisabled('mqtt')).toBe(true);
    expect(drivers.isDisabled('OPC_UA')).toBe(true);
    expect(drivers.for('INTERNAL')).toBeDefined();
    expect(drivers.isDisabled('TCP_IP')).toBe(false);
  });

  it('refuses to create a connection of a switched-off driver', async () => {
    const prisma = {
      project: { findUnique: jest.fn().mockResolvedValue({ id: 'p' }) },
    };
    const service = new DatasourcesService(
      prisma as unknown as PrismaService,
      {} as OpcUaClientService,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      new DatasourceDrivers({ enabled: ['opcua'] }),
    );
    await expect(
      service.create('p', {
        name: 'Broker',
        externalId: 'b',
        type: 'MQTT',
        config: { endpoint: 'mqtt://127.0.0.1' },
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'DRIVER_DISABLED' }),
    });
  });

  it('chooses value keys and live types by driver', () => {
    const tag = { id: 't', address: 'HR:5', dataType: 'INT16', config: {} };
    expect(tagValueKey({ ...tag, datasource: { type: 'modbus_rtu' } })).toMatch(
      /^mb\|HR\|5\|/,
    );
    expect(
      tagValueKey({
        ...tag,
        address: 'ns=2;s=A',
        datasource: { type: 'OPC_UA' },
      }),
    ).toBe('ns=2;s=A');
    expect(isLiveDatasourceType('MQTT')).toBe(true);
    expect(isLiveDatasourceType('SIMULATOR')).toBe(false);
    expect(isLiveDatasourceType('TCP_IP')).toBe(false);
  });

  it('validates tags with the driver of the connection', () => {
    expect(() =>
      STATIC_DRIVERS.for('MQTT')?.normalizeTag?.(
        { address: 'plant/#', dataType: 'NUMBER' },
        2,
      ),
    ).toThrow(BadRequestException);
    expect(
      STATIC_DRIVERS.for('MODBUS_TCP')?.normalizeTag?.({
        address: 'HR:10',
        dataType: 'FLOAT32',
      }),
    ).toMatchObject({ address: 'HR:10', dataType: 'FLOAT32' });
  });
});

describe('Modbus multi-write', () => {
  const modbus = { write: jest.fn() };
  const prisma = { tag: { findMany: jest.fn(), findFirst: jest.fn() } };
  const service = new TagWriteService(
    prisma as unknown as PrismaService,
    {} as OpcUaClientService,
    undefined,
    undefined,
    undefined,
    modbus as unknown as ModbusClientService,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    modbus.write.mockResolvedValue({ writtenAt: Date.now(), latencyMs: 1 });
  });

  it('sends adjacent holding registers in one request', async () => {
    prisma.tag.findMany.mockResolvedValue([
      holdingTag('a', 10),
      holdingTag('b', 11, 'INT32'),
      holdingTag('c', 20),
    ]);
    const results = await service.writeMany('p', [
      { tagId: 'a', value: 1, consumer: 'designer' },
      { tagId: 'b', value: 2, consumer: 'designer' },
      { tagId: 'c', value: 3, consumer: 'designer' },
    ]);
    expect(results.map((result) => result.status)).toEqual([
      'Good',
      'Good',
      'Good',
    ]);
    expect(modbus.write).toHaveBeenCalledTimes(2);
    expect(modbus.write).toHaveBeenNthCalledWith(1, expect.anything(), {
      area: 'HR',
      offset: 10,
      registers: [1, 0, 2],
    });
    expect(modbus.write).toHaveBeenNthCalledWith(2, expect.anything(), {
      area: 'HR',
      offset: 20,
      registers: [3],
    });
  });

  it('reports each tag on its own', async () => {
    prisma.tag.findMany.mockResolvedValue([
      holdingTag('a', 10),
      { ...holdingTag('ro', 11), access: 'READ' },
      holdingTag('c', 30),
    ]);
    modbus.write
      .mockResolvedValueOnce({ writtenAt: 1, latencyMs: 1 })
      .mockRejectedValueOnce(new ModbusError('TIMEOUT'));
    const results = await service.writeMany('p', [
      { tagId: 'a', value: 1, consumer: 'designer' },
      { tagId: 'ro', value: 1, consumer: 'designer' },
      { tagId: 'c', value: 1, consumer: 'designer' },
      { tagId: 'missing', value: 1, consumer: 'designer' },
    ]);
    expect(results).toEqual([
      expect.objectContaining({ tagId: 'a', status: 'Good' }),
      expect.objectContaining({ tagId: 'ro', error: 'Tag is read-only' }),
      expect.objectContaining({ tagId: 'c', status: 'TIMEOUT' }),
      expect.objectContaining({ tagId: 'missing', error: 'Tag not found' }),
    ]);
  });
});

describe('MQTT helpers', () => {
  it('parses a JSON payload once for every tag of the topic', () => {
    const parse = jest.spyOn(JSON, 'parse');
    const values = decodeMqttMessage(
      Buffer.from('{"speed":42,"run":true,"name":"L1"}'),
      [
        { dataType: 'NUMBER', jsonPath: 'speed' },
        { dataType: 'BOOL', jsonPath: 'run' },
        { dataType: 'STRING', jsonPath: 'name' },
        { dataType: 'NUMBER', jsonPath: 'missing' },
      ],
    );
    expect(parse).toHaveBeenCalledTimes(1);
    parse.mockRestore();
    expect(values.map((value) => value.value)).toEqual([42, true, 'L1', null]);
    expect(values[3].quality).toBe('BAD_NOT_FOUND');
  });

  it('backs off reconnects with jitter up to a minute', () => {
    expect(mqttReconnectDelay(1, () => 1)).toBe(5_000);
    expect(mqttReconnectDelay(3, () => 1)).toBe(20_000);
    expect(mqttReconnectDelay(10, () => 1)).toBe(60_000);
    expect(mqttReconnectDelay(10, () => 0)).toBe(30_000);
  });

  it('validates a persistent session and the Last Will', () => {
    expect(() =>
      normalizeMqttConfig({ endpoint: 'mqtt://b', cleanSession: false }),
    ).toThrow(/fixed client ID/);
    expect(
      normalizeMqttConfig({
        endpoint: 'mqtt://b',
        clientId: 'fine-1',
        cleanSession: false,
        will: { topic: 'fine/status', retain: true },
      }),
    ).toMatchObject({
      cleanSession: false,
      will: { topic: 'fine/status', payload: 'offline', retain: true },
    });
    expect(() =>
      normalizeMqttConfig({ endpoint: 'mqtt://b', will: { topic: 'a/+' } }),
    ).toThrow(/wildcards/);
    expect(
      normalizeMqttConfig({ endpoint: 'mqtt://b', will: { topic: '' } }),
    ).not.toHaveProperty('will');
  });
});

describe('Collector settings cache', () => {
  it('reads connection settings once per interval, again after forget()', async () => {
    const store = new TagValueStore();
    const prisma = {
      datasource: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ type: 'INTERNAL', config: {} }),
      },
    };
    const variables = { read: jest.fn().mockResolvedValue(new Map()) };
    const collector = new TagValueCollector(
      prisma as unknown as PrismaService,
      {} as OpcUaClientService,
      store,
      undefined,
      undefined,
      variables as unknown as InternalVariableStore,
    );
    const now = Date.now();
    await store.touch('ds', ['v|1'], now);
    await collector.tick(now);
    await collector.tick(now + 1_000);
    expect(prisma.datasource.findUnique).toHaveBeenCalledTimes(1);
    await collector.forget('ds');
    await collector.tick(now + 2_000);
    expect(prisma.datasource.findUnique).toHaveBeenCalledTimes(2);

    const diagnostics = new DatasourceDiagnosticsService(
      {
        project: { findUnique: jest.fn().mockResolvedValue({ id: 'p' }) },
        datasource: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'ds',
              name: 'Vars',
              type: 'INTERNAL',
              config: {},
              _count: { tags: 1 },
            },
            {
              id: 'mq',
              name: 'Broker',
              type: 'MQTT',
              config: {},
              _count: { tags: 0 },
            },
          ]),
        },
      } as unknown as PrismaService,
      new DatasourceDrivers({ enabled: ['opcua'] }),
      collector,
    );
    const report = await diagnostics.project('p');
    expect(report.datasources).toEqual([
      expect.objectContaining({
        datasourceId: 'ds',
        state: 'READING',
        reader: expect.objectContaining({ watched: 1, healthy: true }),
      }),
      expect.objectContaining({ datasourceId: 'mq', state: 'DRIVER_DISABLED' }),
    ]);
    await collector.onModuleDestroy();
  });
});
