/**
 * Local MQTT broker for development and tests, optionally publishing demo
 * values so MQTT tags can be tried without a device.
 *
 *   pnpm mqtt:broker                      # mqtt://127.0.0.1:1883
 *   MQTT_BROKER_PORT=1884 pnpm mqtt:broker
 *
 * Demo topics (retained, every second):
 *   demo/temperature   NUMBER  sine wave around 25.0
 *   demo/pump/running  BOOL    "true" / "false", toggles every 5 s
 *   demo/line1         JSON    {"speed": <0..100>, "count": <counter>}
 * Anything published to demo/setpoint is echoed on demo/setpoint/state.
 */
import { createBroker } from 'aedes';
import { createServer, type AddressInfo, type Server } from 'node:net';

export interface MqttBrokerOptions {
  host?: string;
  /** 0 picks a free port. */
  port?: number;
  /** Publish the demo topics every second. */
  animate?: boolean;
  /** Only this user name / password may connect. */
  credentials?: { username: string; password: string };
}

export interface MqttBroker {
  host: string;
  port: number;
  url: string;
  /** Publishes a message as if a device sent it. */
  publish(topic: string, payload: string, retain?: boolean): Promise<void>;
  /** Messages clients published, oldest first. */
  received: { topic: string; payload: string; retain: boolean }[];
  /** Clients connected right now. */
  connectedClients(): number;
  close(): Promise<void>;
}

export async function startMqttBroker(
  options: MqttBrokerOptions = {},
): Promise<MqttBroker> {
  const host = options.host ?? '127.0.0.1';
  const aedes = createBroker();
  const received: MqttBroker['received'] = [];
  if (options.credentials) {
    const { username, password } = options.credentials;
    aedes.authenticate = (_client, user, pass, done) => {
      const ok = user === username && pass?.toString() === password;
      done(
        ok
          ? null
          : Object.assign(new Error('Bad user name or password'), {
              returnCode: 4,
            }),
        ok,
      );
    };
  }
  const publish = (topic: string, payload: string, retain = false) =>
    new Promise<void>((resolve, reject) =>
      aedes.publish(
        {
          cmd: 'publish',
          topic,
          payload: Buffer.from(payload),
          qos: 0,
          retain,
          dup: false,
        },
        (error) => (error ? reject(error) : resolve()),
      ),
    );
  aedes.on('publish', (packet, client) => {
    if (!client) return;
    const payload = packet.payload.toString();
    received.push({ topic: packet.topic, payload, retain: packet.retain });
    if (packet.topic === 'demo/setpoint')
      void publish('demo/setpoint/state', payload, true);
  });

  const server: Server = createServer(aedes.handle);
  await new Promise<void>((resolve) =>
    server.listen(options.port ?? 0, host, resolve),
  );
  const { port } = server.address() as AddressInfo;

  let tick: NodeJS.Timeout | undefined;
  if (options.animate) {
    let seconds = 0;
    tick = setInterval(() => {
      seconds += 1;
      const temperature = (25 + 5 * Math.sin(seconds / 10)).toFixed(2);
      void publish('demo/temperature', temperature, true);
      void publish(
        'demo/pump/running',
        String(Math.floor(seconds / 5) % 2 === 0),
        true,
      );
      void publish(
        'demo/line1',
        JSON.stringify({
          speed: Math.round(50 + 50 * Math.sin(seconds / 7)),
          count: seconds,
        }),
        true,
      );
    }, 1_000);
  }

  return {
    host,
    port,
    url: `mqtt://${host}:${port}`,
    publish,
    received,
    connectedClients: () => aedes.connectedClients,
    close: () =>
      new Promise<void>((resolve) => {
        clearInterval(tick);
        aedes.close(() => server.close(() => resolve()));
      }),
  };
}

if (require.main === module) {
  const port = Number(process.env.MQTT_BROKER_PORT ?? 1883);
  const host = process.env.MQTT_BROKER_HOST ?? '127.0.0.1';
  void startMqttBroker({ host, port, animate: true }).then((broker) => {
    console.log(
      `MQTT broker on ${broker.url} publishing demo/* every second. Ctrl+C to stop.`,
    );
    const stop = () => void broker.close().then(() => process.exit(0));
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  });
}
