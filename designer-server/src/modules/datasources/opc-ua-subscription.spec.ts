import { ConfigService } from '@nestjs/config';
import { DataType, OPCUAServer, Variant } from 'node-opcua';
import { OpcUaClientService, OpcUaReadResult } from './opc-ua-client.service';
import { OpcUaSubscription } from './opc-ua-subscription';

/**
 * Against a real node-opcua server with 10,000 variables: one subscription
 * monitors all of them and reports only what changed.
 */
const NODE_COUNT = 10_000;
const PORT = 48_000 + Math.floor(Math.random() * 1_000);

jest.setTimeout(60_000);

describe('OpcUaSubscription (real OPC UA server)', () => {
  let server: OPCUAServer;
  const values = new Float64Array(NODE_COUNT);
  const client = new OpcUaClientService({
    get: jest.fn().mockReturnValue('*'),
  } as unknown as ConfigService);
  const config = client.parseConfig({
    endpoint: `opc.tcp://127.0.0.1:${PORT}/UA/Test`,
  });
  const nodeId = (index: number) => `ns=1;s=Load.${index}`;

  beforeAll(async () => {
    server = new OPCUAServer({
      port: PORT,
      hostname: '127.0.0.1',
      resourcePath: '/UA/Test',
      allowAnonymous: true,
    });
    await server.initialize();
    const addressSpace = server.engine.addressSpace!;
    const namespace = addressSpace.getOwnNamespace();
    const folder = namespace.addObject({
      organizedBy: addressSpace.rootFolder.objects,
      browseName: 'Load',
    });
    for (let index = 0; index < NODE_COUNT; index += 1) {
      namespace.addVariable({
        componentOf: folder,
        browseName: `Tag${index}`,
        nodeId: nodeId(index),
        dataType: 'Double',
        value: {
          get: () =>
            new Variant({ dataType: DataType.Double, value: values[index] }),
        },
      });
    }
    await server.start();
  });

  afterAll(async () => {
    await client.onModuleDestroy();
    await server.shutdown(0);
  });

  it('monitors 10k nodes, reports changes and drops unwatched nodes', async () => {
    const received = new Map<string, OpcUaReadResult>();
    const closed = jest.fn();
    const subscription: OpcUaSubscription = await client.subscribe(config, {
      onChanges: (readings) => {
        for (const reading of readings) received.set(reading.nodeId, reading);
      },
      onClosed: closed,
    });
    const all = Array.from({ length: NODE_COUNT }, (_, index) => nodeId(index));

    const refused = await subscription.sync([
      ...all,
      'ns=1;s=Missing',
      'bad id',
    ]);

    expect(refused.map((reading) => reading.quality).sort()).toEqual([
      'BadNodeIdInvalid',
      'BadNodeIdUnknown',
    ]);
    // Initial values of every monitored node.
    await waitFor(() => received.size === NODE_COUNT);

    received.clear();
    values[42] = 4.2;
    await waitFor(() => received.has(nodeId(42)));
    expect(received.get(nodeId(42))).toEqual(
      expect.objectContaining({ value: 4.2, quality: 'Good' }),
    );
    // Unchanged nodes are not reported again.
    expect(received.size).toBeLessThan(10);

    // Refused nodes are reported once, not on every sync.
    expect(await subscription.sync([...all, 'ns=1;s=Missing'])).toEqual([]);

    await subscription.sync(all.slice(0, 100));
    expect(subscription.size).toBe(100);
    received.clear();
    values[5_000] = 50;
    values[7] = 7;
    await waitFor(() => received.has(nodeId(7)));
    expect(received.has(nodeId(5_000))).toBe(false);

    await subscription.close();
    expect(subscription.closed).toBe(true);
    expect(closed).toHaveBeenCalledTimes(1);
  });
});

async function waitFor(condition: () => boolean, timeoutMs = 20_000) {
  const started = Date.now();
  while (!condition()) {
    if (Date.now() - started > timeoutMs) throw new Error('Timed out');
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}
