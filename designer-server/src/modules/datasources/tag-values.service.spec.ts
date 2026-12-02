import { BadGatewayException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../database/prisma.service';
import { OpcUaClientService } from './opc-ua-client.service';
import { TagMetadataCache } from './tag-metadata-cache.service';
import { TagValueCollector } from './tag-value-collector.service';
import { TagValueStore } from './tag-value-store.service';
import { TagPushMessage, TagValuesHub } from './tag-values-hub.service';
import {
  TAG_CHANGE_FLUSH_MS,
  TAG_CHANGE_LOG_LENGTH,
  TAG_DEMAND_TTL_MS,
  TAG_WS_MAX_BUFFERED_BYTES,
} from './tag-values.constants';
import { TagValuesService } from './tag-values.service';

const projectId = '10000000-0000-4000-8000-000000000001';
const datasourceId = '30000000-0000-4000-8000-000000000001';
const temperatureId = '40000000-0000-4000-8000-000000000001';
const pressureId = '40000000-0000-4000-8000-000000000002';
const timestamp = '2026-09-29T00:00:00.000Z';
const opcUa = {
  type: 'OPC_UA',
  config: { endpoint: 'opc.tcp://localhost:4840' },
};

interface TagRow {
  id: string;
  datasourceId: string;
  address: string;
  dataType: string;
  config: unknown;
  datasource: { type: string; config: unknown };
}

function tag(id: string, address: string, extra: Partial<TagRow> = {}): TagRow {
  return {
    id,
    datasourceId,
    address,
    dataType: 'DOUBLE',
    config: {},
    datasource: opcUa,
    ...extra,
  };
}

/** Stands in for OpcUaSubscription: records synced nodes, emits changes on demand. */
class FakeSubscription {
  nodeIds: string[] = [];
  closed = false;
  constructor(
    readonly handlers: {
      onChanges(readings: unknown[]): void;
      onClosed(error?: Error): void;
    },
  ) {}
  sync = jest.fn((nodeIds: string[]) => {
    this.nodeIds = [...nodeIds].sort();
    return Promise.resolve([]);
  });
  close = jest.fn(() => {
    this.closed = true;
    return Promise.resolve();
  });
  change(nodeId: string, value: unknown) {
    this.handlers.onChanges([{ nodeId, value, quality: 'Good', timestamp }]);
  }
}

function setup({
  status = 'STOPPED',
  tags = [
    tag(temperatureId, 'ns=2;s=Temperature'),
    tag(pressureId, 'ns=2;s=Pressure'),
  ],
  subscriptions = false,
}: { status?: string; tags?: TagRow[]; subscriptions?: boolean } = {}) {
  const prisma = {
    project: {
      findUnique: jest.fn().mockResolvedValue({ status }),
      findMany: jest.fn().mockResolvedValue([{ id: projectId, status }]),
    },
    tag: {
      findMany: jest.fn(({ where }: { where: { projectId: string } }) =>
        Promise.resolve(where.projectId === projectId ? tags : []),
      ),
    },
    datasource: { findUnique: jest.fn().mockResolvedValue(opcUa) },
  };
  const opcUaClient = {
    parseConfig: jest.fn().mockReturnValue({}),
    read: jest.fn((_config: unknown, nodeIds: string[]) =>
      Promise.resolve(
        nodeIds.map((nodeId, index) => ({
          nodeId,
          value: 40 + index,
          quality: 'Good',
          timestamp,
        })),
      ),
    ),
    subscribe: jest.fn(
      (_config: unknown, handlers: FakeSubscription['handlers']) => {
        const subscription = new FakeSubscription(handlers);
        subscriptionsOpened.push(subscription);
        return Promise.resolve(subscription);
      },
    ),
  };
  const subscriptionsOpened: FakeSubscription[] = [];
  const store = new TagValueStore();
  const collector = new TagValueCollector(
    prisma as unknown as PrismaService,
    opcUaClient as unknown as OpcUaClientService,
    store,
    {
      get: (key: string) =>
        key === 'OPC_UA_SUBSCRIPTIONS_ENABLED' ? subscriptions : undefined,
    } as unknown as ConfigService,
  );
  const tagMetadata = new TagMetadataCache(prisma as unknown as PrismaService);
  const service = new TagValuesService(
    prisma as unknown as PrismaService,
    store,
    collector,
    tagMetadata,
  );
  return {
    prisma,
    opcUaClient,
    store,
    collector,
    service,
    tagMetadata,
    subscriptionsOpened,
  };
}

describe('TagValuesService', () => {
  it('reads only the requested tags of the project', async () => {
    const { service, prisma, opcUaClient } = setup();

    const result = await service.read(projectId, { tagIds: [temperatureId] });

    expect(prisma.tag.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { projectId } }),
    );
    expect(opcUaClient.read).toHaveBeenCalledWith({}, ['ns=2;s=Temperature']);
    expect(result.values).toEqual({
      [temperatureId]: { value: 40, quality: 'Good', timestamp, datasourceId },
    });
    expect(result.errors).toEqual([]);
  });

  it('ignores tag IDs of other projects', async () => {
    const { service } = setup();
    const result = await service.read(projectId, {
      tagIds: ['40000000-0000-4000-8000-00000000ffff'],
    });
    expect(result.values).toEqual({});
  });

  it('loads tag metadata once for repeated requests', async () => {
    const { service, prisma } = setup();
    await service.read(projectId, { tagIds: [temperatureId] });
    await service.read(projectId, { tagIds: [temperatureId, pressureId] });
    expect(prisma.tag.findMany).toHaveBeenCalledTimes(1);
  });

  it('reloads tag metadata after it was invalidated', async () => {
    const { service, prisma, tagMetadata } = setup();
    await service.read(projectId, { tagIds: [temperatureId] });
    tagMetadata.invalidate(projectId);
    await service.read(projectId, { tagIds: [temperatureId] });
    expect(prisma.tag.findMany).toHaveBeenCalledTimes(2);
  });

  it('serves repeated requests from the store without reading the PLC again', async () => {
    const { service, opcUaClient } = setup();

    await service.read(projectId, { tagIds: [temperatureId] });
    const second = await service.read(projectId, { tagIds: [temperatureId] });

    expect(opcUaClient.read).toHaveBeenCalledTimes(1);
    expect(second.values[temperatureId].value).toBe(40);
  });

  it('shares one PLC read between concurrent requests', async () => {
    const { service, opcUaClient } = setup();
    let resolveRead: (readings: unknown[]) => void = () => undefined;
    opcUaClient.read.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRead = resolve as typeof resolveRead;
        }) as never,
    );

    const first = service.read(projectId, { tagIds: [temperatureId] });
    const second = service.read(projectId, { tagIds: [temperatureId] });
    await new Promise((resolve) => setImmediate(resolve));
    resolveRead([
      { nodeId: 'ns=2;s=Temperature', value: 1, quality: 'Good', timestamp },
    ]);

    const results = await Promise.all([first, second]);
    expect(opcUaClient.read).toHaveBeenCalledTimes(1);
    expect(results.map((result) => result.values[temperatureId].value)).toEqual(
      [1, 1],
    );
  });

  it('blocks Designer OPC UA reads while the project is running', async () => {
    const { service, opcUaClient } = setup({ status: 'RUNNING' });

    const result = await service.read(projectId, {
      tagIds: [temperatureId],
      consumer: 'designer',
    });

    expect(result.errors).toEqual([
      {
        datasourceId,
        message: 'Stop the project before connecting to OPC UA from Designer',
      },
    ]);
    expect(result.values).toEqual({});
    expect(opcUaClient.read).not.toHaveBeenCalled();
  });

  it('requires a running project for runtime OPC UA reads', async () => {
    const { service, opcUaClient } = setup({ status: 'STOPPED' });

    const result = await service.read(projectId, {
      tagIds: [temperatureId],
      consumer: 'runtime',
    });

    expect(result.errors).toEqual([
      {
        datasourceId,
        message:
          'Project must be running before the runtime can connect to OPC UA',
      },
    ]);
    expect(opcUaClient.read).not.toHaveBeenCalled();
  });

  it('reports a failed PLC read without retrying it on every request', async () => {
    const { service, opcUaClient } = setup();
    opcUaClient.read.mockRejectedValue(
      new BadGatewayException(
        'OPC UA server is unavailable or rejected the request',
      ),
    );
    const error = {
      datasourceId,
      message: 'OPC UA server is unavailable or rejected the request',
    };

    const first = await service.read(projectId, { tagIds: [temperatureId] });
    const second = await service.read(projectId, { tagIds: [temperatureId] });

    expect(first.errors).toEqual([error]);
    expect(second.errors).toEqual([error]);
    expect(second.values).toEqual({});
    expect(opcUaClient.read).toHaveBeenCalledTimes(1);
  });

  it('returns typed simulated values in simulator and live mode', async () => {
    const simulator = { type: 'SIMULATOR', config: {} };
    const runningId = '40000000-0000-4000-8000-000000000003';
    const speedId = '40000000-0000-4000-8000-000000000004';
    const { service, opcUaClient } = setup({
      tags: [
        tag(runningId, 'sim.running', {
          datasource: simulator,
          dataType: 'BOOL',
          config: { simulation: { value: true } },
        }),
        tag(speedId, 'sim.speed', {
          datasource: simulator,
          dataType: 'FLOAT',
          config: { simulation: { mode: 'sawtooth', min: 10, max: 20 } },
        }),
      ],
    });
    const tagIds = [runningId, speedId];

    const simulated = await service.read(projectId, {
      tagIds,
      mode: 'simulator',
    });
    const live = await service.read(projectId, { tagIds, mode: 'live' });

    expect(simulated.values[runningId]).toEqual(
      expect.objectContaining({ value: true, quality: 'GOOD' }),
    );
    const speed = simulated.values[speedId].value as number;
    expect(speed).toBeGreaterThanOrEqual(10);
    expect(speed).toBeLessThanOrEqual(20);
    // Live mode generates SIMULATOR tags too (Designer simulation, preview, runtime).
    expect(live.values[runningId]).toEqual(
      expect.objectContaining({ value: true, quality: 'GOOD' }),
    );
    expect(live.errors).toEqual([]);
    expect(opcUaClient.read).not.toHaveBeenCalled();
  });
});

describe('TagValueCollector', () => {
  it('polls every watched node in one read and stops when nobody watches', async () => {
    const { service, collector, opcUaClient } = setup();
    await service.read(projectId, { tagIds: [temperatureId, pressureId] });
    opcUaClient.read.mockClear();

    await collector.tick(Date.now());
    expect(opcUaClient.read).toHaveBeenCalledTimes(1);
    expect(opcUaClient.read.mock.calls[0][1].sort()).toEqual([
      'ns=2;s=Pressure',
      'ns=2;s=Temperature',
    ]);

    opcUaClient.read.mockClear();
    await collector.tick(Date.now() + TAG_DEMAND_TTL_MS + 1);
    expect(opcUaClient.read).not.toHaveBeenCalled();
  });
});

const flushed = () =>
  new Promise((resolve) => setTimeout(resolve, TAG_CHANGE_FLUSH_MS + 20));

describe('TagValueCollector with OPC UA subscriptions', () => {
  it('monitors watched nodes through a subscription instead of polling', async () => {
    const { service, collector, opcUaClient, subscriptionsOpened } = setup({
      subscriptions: true,
    });
    await service.read(projectId, { tagIds: [temperatureId, pressureId] });
    opcUaClient.read.mockClear();

    await collector.tick(Date.now());
    await collector.tick(Date.now());

    expect(opcUaClient.subscribe).toHaveBeenCalledTimes(1);
    expect(opcUaClient.read).not.toHaveBeenCalled();
    const [subscription] = subscriptionsOpened;
    expect(subscription.nodeIds).toEqual([
      'ns=2;s=Pressure',
      'ns=2;s=Temperature',
    ]);

    subscription.change('ns=2;s=Temperature', 99);
    await flushed();
    const result = await service.read(projectId, { tagIds: [temperatureId] });
    expect(result.values[temperatureId].value).toBe(99);
    expect(opcUaClient.read).not.toHaveBeenCalled();
  });

  it('closes the subscription when nobody watches any more', async () => {
    const { service, collector, subscriptionsOpened } = setup({
      subscriptions: true,
    });
    await service.read(projectId, { tagIds: [temperatureId] });
    await collector.tick(Date.now());

    await collector.tick(Date.now() + TAG_DEMAND_TTL_MS + 1);

    expect(subscriptionsOpened[0].close).toHaveBeenCalled();
  });

  it('polls when the server refuses subscriptions, without retrying every cycle', async () => {
    const { service, collector, opcUaClient } = setup({ subscriptions: true });
    opcUaClient.subscribe.mockRejectedValue(
      new BadGatewayException('OPC UA server rejected the subscription'),
    );
    await service.read(projectId, { tagIds: [temperatureId] });
    opcUaClient.read.mockClear();

    await collector.tick(Date.now());
    await collector.tick(Date.now());

    expect(opcUaClient.subscribe).toHaveBeenCalledTimes(1);
    expect(opcUaClient.read).toHaveBeenCalledTimes(2);
  });

  it('subscribes again after the subscription ended', async () => {
    const { service, collector, opcUaClient, subscriptionsOpened } = setup({
      subscriptions: true,
    });
    await service.read(projectId, { tagIds: [temperatureId] });
    await collector.tick(Date.now());

    subscriptionsOpened[0].handlers.onClosed(new Error('session lost'));
    await collector.tick(Date.now());

    expect(opcUaClient.subscribe).toHaveBeenCalledTimes(2);
  });
});

describe('TagValueCollector polling', () => {
  it('writes only changed values to the change log', async () => {
    const { service, collector, store } = setup();
    await service.read(projectId, { tagIds: [temperatureId] });
    await collector.tick(Date.now());
    const cursor = await store.cursor(datasourceId);

    await collector.tick(Date.now());

    const { changes } = await store.changesSince(datasourceId, cursor);
    expect(changes.size).toBe(0);
  });
});

describe('TagValueStore change log', () => {
  const reading = (value: number) => ({
    value,
    quality: 'Good',
    timestamp,
    readAt: Date.now(),
  });

  it('returns changes after a cursor, latest value per node', async () => {
    const { store } = setup();
    const cursor = await store.cursor(datasourceId);
    await store.write(datasourceId, new Map([['a', reading(1)]]));
    await store.write(
      datasourceId,
      new Map([
        ['a', reading(2)],
        ['b', reading(3)],
      ]),
    );

    const result = await store.changesSince(datasourceId, cursor);

    expect(result.gap).toBe(false);
    expect(Object.fromEntries(result.changes)).toEqual({
      a: expect.objectContaining({ value: 2 }),
      b: expect.objectContaining({ value: 3 }),
    });
    const next = await store.changesSince(datasourceId, result.cursor);
    expect(next.changes.size).toBe(0);
  });

  it('reports a gap when the reader fell behind the kept batches', async () => {
    const { store } = setup();
    const cursor = await store.cursor(datasourceId);
    for (let index = 0; index <= TAG_CHANGE_LOG_LENGTH; index += 1)
      await store.write(datasourceId, new Map([['a', reading(index)]]));

    expect((await store.changesSince(datasourceId, cursor)).gap).toBe(true);
  });
});

class FakeClient {
  messages: TagPushMessage[] = [];
  bufferedAmount = 0;
  send(message: TagPushMessage) {
    this.messages.push(message);
  }
}

function setupHub(options: Parameters<typeof setup>[0] = {}) {
  const context = setup(options);
  const hub = new TagValuesHub(
    context.prisma as unknown as PrismaService,
    context.store,
    context.service,
    context.tagMetadata,
  );
  return { ...context, hub, client: new FakeClient() };
}

describe('TagValuesHub', () => {
  const subscribe = { id: 1, projectId, tagIds: [temperatureId] };

  it('sends a snapshot, then only the values that changed', async () => {
    const { hub, client, store } = setupHub();
    await hub.subscribe(client, subscribe);
    expect(client.messages).toEqual([
      expect.objectContaining({
        type: 'snapshot',
        id: 1,
        values: { [temperatureId]: expect.objectContaining({ value: 40 }) },
        errors: [],
      }),
    ]);

    await store.write(
      datasourceId,
      new Map([
        [
          'ns=2;s=Temperature',
          { value: 77, quality: 'Good', timestamp, readAt: Date.now() },
        ],
        // Not subscribed: never pushed.
        [
          'ns=2;s=Pressure',
          { value: 5, quality: 'Good', timestamp, readAt: Date.now() },
        ],
      ]),
    );
    await hub.flush();
    await hub.flush();

    expect(client.messages.slice(1)).toEqual([
      expect.objectContaining({
        type: 'delta',
        id: 1,
        values: {
          [temperatureId]: {
            value: 77,
            quality: 'Good',
            timestamp,
            datasourceId,
          },
        },
      }),
    ]);
  });

  it('keeps watched nodes in demand so the collector keeps reading them', async () => {
    const { hub, client, store } = setupHub();
    await hub.subscribe(client, subscribe);
    const later = Date.now() + TAG_DEMAND_TTL_MS + 1;

    await hub.maintain(later);

    expect(await store.demanded(datasourceId, later)).toEqual([
      'ns=2;s=Temperature',
    ]);
  });

  it('sends a new snapshot when the project state blocks the connection', async () => {
    const { hub, client, prisma } = setupHub();
    await hub.subscribe(client, subscribe);
    prisma.project.findUnique.mockResolvedValue({ status: 'RUNNING' });
    prisma.project.findMany.mockResolvedValue([
      { id: projectId, status: 'RUNNING' },
    ]);

    await hub.maintain();
    await new Promise((resolve) => setImmediate(resolve));

    expect(client.messages.at(-1)).toEqual(
      expect.objectContaining({
        type: 'snapshot',
        values: {},
        errors: [
          {
            datasourceId,
            message:
              'Stop the project before connecting to OPC UA from Designer',
          },
        ],
      }),
    );
  });

  it('skips deltas for a congested client and resends a snapshot later', async () => {
    const { hub, client, store } = setupHub();
    await hub.subscribe(client, subscribe);
    client.bufferedAmount = TAG_WS_MAX_BUFFERED_BYTES + 1;

    await store.write(
      datasourceId,
      new Map([
        [
          'ns=2;s=Temperature',
          { value: 88, quality: 'Good', timestamp, readAt: Date.now() },
        ],
      ]),
    );
    await hub.flush();
    expect(client.messages).toHaveLength(1);

    client.bufferedAmount = 0;
    await hub.maintain();
    await new Promise((resolve) => setImmediate(resolve));

    expect(client.messages.at(-1)).toEqual(
      expect.objectContaining({
        type: 'snapshot',
        values: { [temperatureId]: expect.objectContaining({ value: 88 }) },
      }),
    );
  });

  it('stops pushing after unsubscribe', async () => {
    const { hub, client, store } = setupHub();
    await hub.subscribe(client, subscribe);
    hub.disconnect(client);

    await store.write(
      datasourceId,
      new Map([
        [
          'ns=2;s=Temperature',
          { value: 1, quality: 'Good', timestamp, readAt: Date.now() },
        ],
      ]),
    );
    await hub.flush();

    expect(client.messages).toHaveLength(1);
  });

  it('pushes simulated values to live subscriptions at every flush', async () => {
    const simId = '40000000-0000-4000-8000-000000000005';
    const { hub, client } = setupHub({
      // Designer simulation runs while the project is running too: no connection is opened.
      status: 'RUNNING',
      tags: [
        tag(simId, 'sim.angle', {
          datasource: { type: 'SIMULATOR', config: {} },
          dataType: 'FLOAT',
          config: { simulation: { mode: 'sawtooth', min: 0, max: 90 } },
        }),
      ],
    });
    await hub.subscribe(client, { id: 1, projectId, tagIds: [simId] });
    expect(client.messages[0]).toEqual(
      expect.objectContaining({
        type: 'snapshot',
        values: { [simId]: expect.objectContaining({ quality: 'GOOD' }) },
        errors: [],
      }),
    );

    await hub.flush();
    await hub.flush();

    expect(client.messages.slice(1)).toEqual([
      expect.objectContaining({
        type: 'delta',
        values: { [simId]: expect.objectContaining({ quality: 'GOOD' }) },
      }),
      expect.objectContaining({
        type: 'delta',
        values: { [simId]: expect.objectContaining({ quality: 'GOOD' }) },
      }),
    ]);
  });

  it('reports a project that does not exist', async () => {
    const { hub, client, prisma } = setupHub();
    prisma.project.findUnique.mockResolvedValue(null);

    await hub.subscribe(client, subscribe);

    expect(client.messages).toEqual([
      expect.objectContaining({ type: 'error', id: 1, code: 'NOT_FOUND' }),
    ]);
    expect(hub.subscriptionCount(client)).toBe(0);
  });
});
