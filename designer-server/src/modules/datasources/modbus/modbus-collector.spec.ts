import { ConfigService } from '@nestjs/config';
import {
  startModbusSimulator,
  type ModbusSimulator,
} from '../../../../scripts/modbus-simulator';
import { PrismaService } from '../../../database/prisma.service';
import { RedisService } from '../../../database/redis.service';
import { OpcUaClientService } from '../opc-ua-client.service';
import { TagValueCollector } from '../tag-value-collector.service';
import { TagMetadataCache } from '../tag-metadata-cache.service';
import { TagValuesService } from '../tag-values.service';
import { TagValueStore } from '../tag-value-store.service';

jest.mock('node-opcua', () =>
  require('./testing/node-opcua.mock').createNodeOpcuaMock(),
);
import { modbusPointOf, modbusValueKey } from './modbus-address';
import { ModbusClientService } from './modbus-client.service';

const datasourceId = '30000000-0000-4000-8000-000000000001';
const key = (address: string, dataType: string) =>
  modbusValueKey(modbusPointOf({ address, dataType, config: {} }));

describe('TagValueCollector with Modbus TCP', () => {
  let sim: ModbusSimulator;
  let client: ModbusClientService;
  let store: TagValueStore;
  let config: Record<string, unknown>;
  let collector: TagValueCollector;

  beforeEach(async () => {
    sim = await startModbusSimulator();
    client = new ModbusClientService(
      new ConfigService({ MODBUS_ALLOWED_HOSTS: '127.0.0.1' }),
    );
    // Without Redis the store keeps its state in memory (single instance).
    store = new TagValueStore({
      run: () => Promise.resolve(null),
      key: (value: string) => value,
    } as unknown as RedisService);
    config = {
      host: '127.0.0.1',
      port: sim.port,
      timeoutMs: 500,
      pollIntervalMs: 1000,
    };
    const prisma = {
      datasource: {
        findUnique: jest.fn(() =>
          Promise.resolve({ type: 'MODBUS_TCP', config }),
        ),
      },
    };
    collector = new TagValueCollector(
      prisma as unknown as PrismaService,
      {} as OpcUaClientService,
      store,
      undefined,
      client,
    );
  });

  afterEach(async () => {
    await collector.onModuleDestroy();
    await client.onModuleDestroy();
    await sim.close();
  });

  it('polls watched tags once per interval and never overlaps a slow cycle', async () => {
    const counter = key('HR:0', 'INT16');
    const float = key('HR:10', 'FLOAT32');
    let now = 1_000_000;
    await store.touch(datasourceId, [counter, float], now);
    sim.setDelay(150);
    // Two ticks while the first cycle is still waiting for the PLC.
    await Promise.all([collector.tick(now), collector.tick(now + 10)]);
    expect(sim.requests).toHaveLength(2); // HR 0 and HR 10-11, read once
    expect(sim.maxConcurrent).toBe(1);
    const watched = await store.watch(datasourceId, [counter, float], now);
    expect(watched.values.get(counter)).toEqual(
      expect.objectContaining({ value: 1234, quality: 'GOOD' }),
    );
    expect(watched.values.get(float)).toEqual(
      expect.objectContaining({ value: 23.5 }),
    );
    expect(watched.live).toBe(true);

    // The next tick inside the poll interval does not read the PLC.
    now += 400;
    await store.touch(datasourceId, [counter, float], now);
    await collector.tick(now);
    expect(sim.requests).toHaveLength(2);
    now += 1000;
    await store.touch(datasourceId, [counter, float], now);
    await collector.tick(now);
    expect(sim.requests).toHaveLength(4);
  });

  it('keeps the last value with a degraded quality while the PLC is offline', async () => {
    const counter = key('HR:0', 'INT16');
    const now = Date.now();
    await store.touch(datasourceId, [counter], now);
    await collector.tick(now);
    const good = (await store.watch(datasourceId, [counter], now)).values.get(
      counter,
    )!;
    sim.setSilent(true);
    await store.touch(datasourceId, [counter], now + 1_000);
    await collector.tick(now + 1_000);
    const watched = await store.watch(datasourceId, [counter], now + 1_000);
    expect(watched.error).toMatch(/did not answer/);
    expect(watched.values.get(counter)).toEqual(
      expect.objectContaining({
        value: 1234,
        quality: 'UNCERTAIN_LAST_KNOWN_VALUE',
        timestamp: good.timestamp,
      }),
    );
  });

  it('drops the answer of a request made with the previous settings', async () => {
    const counter = key('HR:0', 'INT16');
    const now = Date.now();
    await store.touch(datasourceId, [counter], now);
    sim.setDelay(200);
    const cycle = collector.tick(now);
    await new Promise((resolve) => setTimeout(resolve, 50));
    // The connection is edited while the PLC is still answering.
    await collector.forget(datasourceId);
    await store.clear(datasourceId);
    await cycle;
    const watched = await store.watch(datasourceId, [counter], now);
    expect(watched.values.size).toBe(0);
  });
});

describe('TagValuesService with Modbus TCP tags', () => {
  it('serves decoded, scaled values through the shared store and reports a stopped runtime', async () => {
    const sim = await startModbusSimulator();
    const client = new ModbusClientService(
      new ConfigService({ MODBUS_ALLOWED_HOSTS: '127.0.0.1' }),
    );
    const store = new TagValueStore({
      run: () => Promise.resolve(null),
      key: (value: string) => value,
    } as unknown as RedisService);
    const datasourceConfig = {
      host: '127.0.0.1',
      port: sim.port,
      timeoutMs: 500,
    };
    const tags = [
      {
        id: 'speed',
        address: 'HR:20',
        dataType: 'FLOAT32',
        config: { modbus: { byteOrder: 'CDAB', scale: 2 } },
      },
      { id: 'raw', address: 'HR:0', dataType: 'INT16', config: {} },
      { id: 'broken', address: '40001', dataType: 'INT16', config: {} },
    ].map((tag) => ({
      ...tag,
      datasourceId,
      datasource: { type: 'MODBUS_TCP', config: datasourceConfig },
    }));
    const prisma = {
      project: {
        findUnique: jest.fn().mockResolvedValue({ status: 'STOPPED' }),
      },
      datasource: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ type: 'MODBUS_TCP', config: datasourceConfig }),
      },
    };
    const collector = new TagValueCollector(
      prisma as unknown as PrismaService,
      {} as OpcUaClientService,
      store,
      undefined,
      client,
    );
    const service = new TagValuesService(
      prisma as unknown as PrismaService,
      store,
      collector,
      {
        resolve: jest.fn().mockResolvedValue(tags),
      } as unknown as TagMetadataCache,
    );
    try {
      const designer = await service.read('p1', {
        tagIds: ['speed', 'raw', 'broken'],
        mode: 'live',
        consumer: 'designer',
      });
      expect(designer.errors).toEqual([]);
      expect(designer.values.speed).toEqual(
        expect.objectContaining({ value: 47, quality: 'GOOD' }),
      );
      expect(designer.values.raw).toEqual(
        expect.objectContaining({ value: 1234, quality: 'GOOD' }),
      );
      // A tag without a valid Modbus address is flagged, never shown as 0.
      expect(designer.values.broken).toEqual(
        expect.objectContaining({ value: null, quality: 'BAD_CONFIG' }),
      );
      // Each tag is read once for the whole project, however many clients ask.
      const before = sim.requests.length;
      await service.read('p1', {
        tagIds: ['speed', 'raw'],
        mode: 'live',
        consumer: 'designer',
      });
      expect(sim.requests.length).toBe(before);

      const runtime = await service.read('p1', {
        tagIds: ['raw'],
        mode: 'live',
        consumer: 'runtime',
      });
      expect(runtime.values).toEqual({});
      expect(runtime.errors[0].message).toMatch(/running/);
    } finally {
      await collector.onModuleDestroy();
      await client.onModuleDestroy();
      await sim.close();
    }
  });
});
