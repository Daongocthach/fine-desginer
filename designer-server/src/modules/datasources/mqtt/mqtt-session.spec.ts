import { ConfigService } from '@nestjs/config';
import {
  startMqttBroker,
  type MqttBroker,
} from '../../../../scripts/mqtt-broker';
import { MqttClientService } from './mqtt-client.service';
import { normalizeMqttConfig, type MqttConnectionConfig } from './mqtt-config';

async function eventually(check: () => void, timeoutMs = 3_000) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    try {
      check();
      return;
    } catch (error) {
      if (Date.now() > until) throw error;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
}

describe('MQTT sessions', () => {
  let broker: MqttBroker;
  let client: MqttClientService;
  let config: MqttConnectionConfig;

  beforeEach(async () => {
    broker = await startMqttBroker();
    client = new MqttClientService(
      new ConfigService({ MQTT_ALLOWED_HOSTS: '127.0.0.1' }),
    );
    config = normalizeMqttConfig({
      endpoint: broker.url,
      will: { topic: 'fine/status', payload: 'offline' },
    });
  });

  afterEach(async () => {
    await client.onModuleDestroy();
    await broker.close();
  });

  function open() {
    let connected = false;
    const session = client.open(config, {
      onMessage: () => undefined,
      onStatus: (value) => (connected = value),
    });
    return { session, connected: () => connected };
  }

  it('writes through the open session instead of a second connection', async () => {
    const { session, connected } = open();
    await eventually(() => expect(connected()).toBe(true));
    await client.publish(config, 'plant/setpoint', '42');
    await eventually(() =>
      expect(broker.received).toContainEqual(
        expect.objectContaining({ topic: 'plant/setpoint', payload: '42' }),
      ),
    );
    expect(broker.connectedClients()).toBe(1);
    expect(client.stats(config)).toMatchObject({ connected: true });
    await session.close();
  });

  it('opens and releases a write connection when no session is open', async () => {
    await client.publish(config, 'plant/setpoint', '1');
    expect(broker.connectedClients()).toBe(1);
    await client.release(config);
    await eventually(() => expect(broker.connectedClients()).toBe(0));
    expect(client.stats(config)).toBeUndefined();
  });

  it('publishes the Last Will only when the session drops', async () => {
    const first = open();
    await eventually(() => expect(first.connected()).toBe(true));
    await first.session.close();
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(broker.received.map((message) => message.topic)).not.toContain(
      'fine/status',
    );

    const second = open();
    await eventually(() => expect(second.connected()).toBe(true));
    // The socket breaks without a DISCONNECT, like a crashed server.
    second.session.client.stream.destroy();
    await eventually(() =>
      expect(broker.received).toContainEqual(
        expect.objectContaining({ topic: 'fine/status', payload: 'offline' }),
      ),
    );
    await second.session.close();
  });
});
