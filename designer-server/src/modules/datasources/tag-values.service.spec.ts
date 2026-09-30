import { BadGatewayException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../database/redis.service';
import { OpcUaClientService } from './opc-ua-client.service';
import { TagMetadataCache } from './tag-metadata-cache.service';
import { TagValueCollector } from './tag-value-collector.service';
import { TagValueStore } from './tag-value-store.service';
import { TAG_DEMAND_TTL_MS } from './tag-values.constants';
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

function setup({
  status = 'STOPPED',
  tags = [
    tag(temperatureId, 'ns=2;s=Temperature'),
    tag(pressureId, 'ns=2;s=Pressure'),
  ],
}: { status?: string; tags?: TagRow[] } = {}) {
  const prisma = {
    project: { findUnique: jest.fn().mockResolvedValue({ status }) },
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
  };
  // Without REDIS_URL the store keeps its state in memory.
  const store = new TagValueStore(
    new RedisService({ get: () => undefined } as unknown as ConfigService),
  );
  const collector = new TagValueCollector(
    prisma as unknown as PrismaService,
    opcUaClient as unknown as OpcUaClientService,
    store,
  );
  const tagMetadata = new TagMetadataCache(prisma as unknown as PrismaService);
  const service = new TagValuesService(
    prisma as unknown as PrismaService,
    store,
    collector,
    tagMetadata,
  );
  return { prisma, opcUaClient, store, collector, service, tagMetadata };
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

  it('returns typed simulated values only in simulator mode', async () => {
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
    expect(live.values).toEqual({});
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

  it('skips the cycle when another API instance claimed it', async () => {
    const { service, collector, store, opcUaClient } = setup();
    await service.read(projectId, { tagIds: [temperatureId] });
    opcUaClient.read.mockClear();
    jest.spyOn(store, 'claimPoll').mockResolvedValue(false);

    await collector.tick(Date.now());

    expect(opcUaClient.read).not.toHaveBeenCalled();
  });
});
