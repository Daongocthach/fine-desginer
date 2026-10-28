import { ConfigService } from '@nestjs/config';
import {
  startMqttBroker,
  type MqttBroker,
} from '../../../../scripts/mqtt-broker';
import { PrismaService } from '../../../database/prisma.service';
import { OpcUaClientService } from '../opc-ua-client.service';
import { TagValueCollector } from '../tag-value-collector.service';
import { TagValueStore } from '../tag-value-store.service';
import { MqttClientService } from './mqtt-client.service';
import { normalizeMqttConfig } from './mqtt-config';
import { mqttValueKey } from './mqtt-tag';

jest.mock('node-opcua', () =>
  jest
    .requireActual<typeof import('../modbus/testing/node-opcua.mock')>(
      '../modbus/testing/node-opcua.mock',
    )
    .createNodeOpcuaMock(),
);

const datasourceId = '30000000-0000-4000-8000-000000000002';
const temperature = mqttValueKey({
  topic: 'plant/temperature',
  dataType: 'NUMBER',
});
const speed = mqttValueKey({
  topic: 'plant/line1',
  dataType: 'NUMBER',
  jsonPath: 'speed',
});

/** Waits until the check passes, as broker messages arrive asynchronously. */
async function eventually(check: () => Promise<void>, timeoutMs = 3_000) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    try {
      await check();
      return;
    } catch (error) {
      if (Date.now() > until) throw error;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
}

describe('TagValueCollector with MQTT', () => {
  let broker: MqttBroker;
  let client: MqttClientService;
  let store: TagValueStore;
  let collector: TagValueCollector;
  let config: Record<string, unknown>;

  beforeEach(async () => {
    broker = await startMqttBroker({
      credentials: { username: 'plant', password: 'secret' },
    });
    client = new MqttClientService(
      new ConfigService({ MQTT_ALLOWED_HOSTS: '127.0.0.1' }),
    );
    store = new TagValueStore();
    config = { endpoint: broker.url, username: 'plant', password: 'secret' };
    const prisma = {
      datasource: {
        findUnique: jest.fn(() => Promise.resolve({ type: 'MQTT', config })),
      },
    };
    collector = new TagValueCollector(
      prisma as unknown as PrismaService,
      {} as OpcUaClientService,
      store,
      undefined,
      undefined,
      undefined,
      client,
    );
  });

  afterEach(async () => {
    await collector.onModuleDestroy();
    await client.onModuleDestroy();
    await broker.close();
  });

  it('subscribes watched topics and stores retained and new messages', async () => {
    await broker.publish('plant/temperature', '21.5', true);
    const now = Date.now();
    await store.touch(datasourceId, [temperature, speed], now);
    await collector.tick(now);

    await eventually(async () => {
      const watched = await store.watch(datasourceId, [temperature], now);
      expect(watched.values.get(temperature)).toEqual(
        expect.objectContaining({ value: 21.5, quality: 'GOOD' }),
      );
    });

    await broker.publish('plant/line1', JSON.stringify({ speed: 87 }));
    await eventually(async () => {
      const watched = await store.watch(datasourceId, [speed], now);
      expect(watched.values.get(speed)).toEqual(
        expect.objectContaining({ value: 87, quality: 'GOOD' }),
      );
    });

    await store.touch(datasourceId, [temperature, speed], now + 1_000);
    await collector.tick(now + 1_000);
    expect(
      (await store.watch(datasourceId, [temperature], now + 1_000)).live,
    ).toBe(true);
  });

  it('reports a refused login as a datasource error', async () => {
    config = { endpoint: broker.url, username: 'plant', password: 'wrong' };
    const now = Date.now();
    await store.touch(datasourceId, [temperature], now);
    await collector.tick(now);
    await eventually(async () => {
      await store.touch(datasourceId, [temperature], Date.now());
      await collector.tick(Date.now());
      const watched = await store.watch(
        datasourceId,
        [temperature],
        Date.now(),
      );
      expect(watched.error).toMatch(/user name or password/);
    });
  });

  it('does not connect to a broker outside MQTT_ALLOWED_HOSTS', async () => {
    config = { endpoint: `mqtt://localhost:${broker.port}` };
    const now = Date.now();
    await store.touch(datasourceId, [temperature], now);
    await collector.tick(now);
    const watched = await store.watch(datasourceId, [temperature], now);
    expect(watched.error).toMatch(/MQTT_ALLOWED_HOSTS/);
  });
});

describe('MqttClientService', () => {
  let broker: MqttBroker;
  let client: MqttClientService;

  beforeEach(async () => {
    broker = await startMqttBroker();
    client = new MqttClientService(
      new ConfigService({ MQTT_ALLOWED_HOSTS: '127.0.0.1' }),
    );
  });

  afterEach(async () => {
    await client.onModuleDestroy();
    await broker.close();
  });

  it('tests the connection and publishes writes', async () => {
    const config = normalizeMqttConfig({ endpoint: broker.url, qos: 1 });
    await expect(client.test(config)).resolves.toEqual(
      expect.objectContaining({ connected: true }),
    );
    await client.publish(config, 'plant/setpoint', '42', { retain: true });
    await client.publish(config, 'plant/setpoint', '43');
    expect(broker.received).toEqual([
      { topic: 'plant/setpoint', payload: '42', retain: true },
      { topic: 'plant/setpoint', payload: '43', retain: false },
    ]);
  });

  it('reports a broker that does not answer', async () => {
    const closed = broker.port;
    await broker.close();
    broker = await startMqttBroker();
    const result = await client.test(
      normalizeMqttConfig({
        endpoint: `mqtt://127.0.0.1:${closed}`,
        connectTimeoutMs: 1_000,
      }),
    );
    expect(result).toEqual({
      connected: false,
      error: expect.stringMatching(/refused|did not answer/) as unknown,
    });
  });
});
