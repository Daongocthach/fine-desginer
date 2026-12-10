import { ConfigService } from '@nestjs/config';
import { DataType, OPCUAServer, Variant } from 'node-opcua';
import { OpcUaClientService } from './opc-ua-client.service';

/**
 * Against a real node-opcua server with a flat folder of 5,000 variables:
 * pages cover every child exactly once, in order, and later pages come from
 * the cached child list.
 */
const NODE_COUNT = 5_000;
const PORT = 49_000 + Math.floor(Math.random() * 1_000);

jest.setTimeout(60_000);

describe('OpcUaClientService.browsePage (real OPC UA server)', () => {
  let server: OPCUAServer;
  const client = new OpcUaClientService({
    get: jest.fn().mockReturnValue('*'),
  } as unknown as ConfigService);
  const config = client.parseConfig({
    endpoint: `opc.tcp://127.0.0.1:${PORT}/UA/Browse`,
  });
  const folder = 'ns=1;s=Flat';

  beforeAll(async () => {
    server = new OPCUAServer({
      port: PORT,
      hostname: '127.0.0.1',
      resourcePath: '/UA/Browse',
      allowAnonymous: true,
    });
    await server.initialize();
    const addressSpace = server.engine.addressSpace!;
    const namespace = addressSpace.getOwnNamespace();
    const flat = namespace.addObject({
      organizedBy: addressSpace.rootFolder.objects,
      browseName: 'Flat',
      nodeId: folder,
    });
    for (let index = 0; index < NODE_COUNT; index += 1) {
      namespace.addVariable({
        componentOf: flat,
        browseName: `Tag${index}`,
        nodeId: `ns=1;s=Flat.${index}`,
        dataType: 'Double',
        value: {
          get: () => new Variant({ dataType: DataType.Double, value: index }),
        },
      });
    }
    await server.start();
  });

  afterAll(async () => {
    await client.onModuleDestroy();
    await server.shutdown(0);
  });

  it('pages through all children with attributes, reusing the cached list', async () => {
    const seen: string[] = [];
    let offset: number | null = 0;
    let loadedAt: number | undefined;
    while (offset !== null) {
      const page = await client.browsePage(config, folder, {
        offset,
        limit: 1_000,
      });
      expect(page.total).toBe(NODE_COUNT);
      expect(page.truncated).toBe(false);
      loadedAt ??= page.loadedAt;
      expect(page.loadedAt).toBe(loadedAt);
      seen.push(...page.nodes.map((node) => node.nodeId));
      offset = page.nextOffset;
    }
    expect(seen).toHaveLength(NODE_COUNT);
    expect(new Set(seen).size).toBe(NODE_COUNT);

    const first = await client.browsePage(config, folder, { limit: 2 });
    expect(first.nodes[0]).toEqual(
      expect.objectContaining({
        nodeClass: 'Variable',
        dataType: 'DOUBLE',
        readable: true,
        path: [first.nodes[0].displayName],
      }),
    );
    expect(first.nextOffset).toBe(2);

    // fresherThan newer than the cached list browses the server again.
    const refreshed = await client.browsePage(config, folder, {
      limit: 1,
      fresherThan: Date.now() + 1,
    });
    expect(refreshed.loadedAt).toBeGreaterThan(loadedAt!);
    expect(refreshed.total).toBe(NODE_COUNT);
  });

  it('clamps an offset past the end and rejects invalid NodeIds', async () => {
    const past = await client.browsePage(config, folder, { offset: 9_999_999 });
    expect(past).toEqual(
      expect.objectContaining({
        nodes: [],
        offset: NODE_COUNT,
        nextOffset: null,
      }),
    );
    await expect(client.browsePage(config, 'not a node id')).rejects.toThrow(
      'Invalid OPC UA NodeId',
    );
  });

  it('searches across nested folders reusing the browse cache and enforces limits', async () => {
    const exact = await client.searchNodes(config, 'ns=0;i=85', 'tag4999');
    expect(exact.nodes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          nodeId: 'ns=1;s=Flat.4999',
          displayName: 'Tag4999',
          dataType: 'DOUBLE',
          readable: true,
          path: ['Flat', 'Tag4999'],
        }),
      ]),
    );

    const limited = await client.searchNodes(config, folder, 'Tag', {
      limit: 5,
    });
    expect(limited.nodes).toHaveLength(5);
    expect(limited.truncated).toBe(true);

    await expect(
      client.searchNodes(config, 'not a node id', 'Tag'),
    ).rejects.toThrow('Invalid OPC UA NodeId');
  });
});
