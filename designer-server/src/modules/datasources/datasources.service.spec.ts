import { PrismaService } from '../../database/prisma.service';
import { DatasourcesService } from './datasources.service';
import { OpcUaClientService } from './opc-ua-client.service';

const datasourceId = '30000000-0000-4000-8000-000000000001';
const projectId = '10000000-0000-4000-8000-000000000001';

/** Prisma mock for snapshots: one datasource row and the requesting project. */
function prismaWith(datasource: unknown, status = 'STOPPED') {
  return {
    datasource: { findUnique: jest.fn().mockResolvedValue(datasource) },
    project: { findUnique: jest.fn().mockResolvedValue({ status }) },
  } as unknown as PrismaService & {
    datasource: { findUnique: jest.Mock };
  };
}

describe('DatasourcesService', () => {
  const opcUaClient = {
    parseConfig: jest.fn(),
    testConnection: jest.fn(),
    read: jest.fn(),
    browse: jest.fn(),
    release: jest.fn(),
  } as unknown as OpcUaClientService;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects a duplicate connection name across the system', async () => {
    const service = new DatasourcesService(
      {
        datasource: {
          findMany: jest.fn().mockResolvedValue([
            {
              name: 'Line 1',
              type: 'OPC_UA',
              config: { endpoint: 'opc.tcp://localhost:4840' },
            },
          ]),
          create: jest.fn(),
        },
      } as unknown as PrismaService,
      opcUaClient,
    );

    await expect(
      service.create({
        externalId: 'line-2',
        name: '  LINE 1  ',
        type: 'OPC_UA',
        config: { endpoint: 'opc.tcp://localhost:4841' },
      }),
    ).rejects.toThrow('Connection name already exists');
  });

  it('rejects a duplicate endpoint across communication protocols', async () => {
    const service = new DatasourcesService(
      {
        datasource: {
          findMany: jest.fn().mockResolvedValue([
            {
              name: 'Broker 1',
              type: 'MQTT',
              config: { endpoint: 'mqtt://LOCALHOST:1883/' },
            },
          ]),
          create: jest.fn(),
        },
      } as unknown as PrismaService,
      opcUaClient,
    );

    await expect(
      service.create({
        externalId: 'broker-2',
        name: 'Broker 2',
        type: 'MQTT',
        config: { endpoint: 'mqtt://localhost:1883' },
      }),
    ).rejects.toThrow('Connection endpoint already exists');
  });

  it('reports a simulator as ready without attempting a network connection', async () => {
    const findUnique = jest.fn().mockResolvedValue({
      id: datasourceId,
      name: 'Local simulator',
      type: 'simulator',
      status: 'ACTIVE',
      _count: { tags: 3 },
    });
    const service = new DatasourcesService(
      {
        datasource: { findUnique },
      } as unknown as PrismaService,
      opcUaClient,
    );

    const result = await service.testConnection(datasourceId);

    expect(result).toEqual(
      expect.objectContaining({
        datasourceId,
        type: 'SIMULATOR',
        connected: true,
        supported: true,
        status: 'SIMULATED',
        tagCount: 3,
      }),
    );
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: datasourceId } }),
    );
  });

  it('does not claim PLC protocols are connected before drivers exist', async () => {
    const service = new DatasourcesService(
      {
        datasource: {
          findUnique: jest.fn().mockResolvedValue({
            id: datasourceId,
            name: 'PLC',
            type: 'MODBUS_TCP',
            status: 'ACTIVE',
            _count: { tags: 1 },
          }),
        },
      } as unknown as PrismaService,
      opcUaClient,
    );

    await expect(service.testConnection(datasourceId)).resolves.toEqual(
      expect.objectContaining({
        connected: false,
        supported: false,
        status: 'UNSUPPORTED',
      }),
    );
  });

  it('opens a real OPC UA connection for OPC_UA datasources', async () => {
    const config = {
      endpoint: 'opc.tcp://localhost:4840',
      securityMode: 1,
      securityPolicy: 'http://opcfoundation.org/UA/SecurityPolicy#None',
      connectionTimeoutMs: 5000,
      userIdentity: { type: 0 },
    };
    jest.spyOn(opcUaClient, 'parseConfig').mockReturnValue(config as never);
    jest.spyOn(opcUaClient, 'testConnection').mockResolvedValue(undefined);
    const service = new DatasourcesService(
      {
        datasource: {
          findUnique: jest.fn().mockResolvedValue({
            id: datasourceId,
            name: 'OPC UA simulator',
            type: 'OPC_UA',
            status: 'ACTIVE',
            config: { endpoint: config.endpoint },
            _count: { tags: 2 },
          }),
        },
      } as unknown as PrismaService,
      opcUaClient,
    );

    await expect(service.testConnection(datasourceId)).resolves.toEqual(
      expect.objectContaining({
        connected: true,
        supported: true,
        status: 'CONNECTED',
      }),
    );
    expect(opcUaClient.testConnection).toHaveBeenCalledWith(config);
  });

  it('blocks Designer OPC UA snapshots while the project is running', async () => {
    const service = new DatasourcesService(
      prismaWith(
        {
          id: datasourceId,
          type: 'OPC_UA',
          config: { endpoint: 'opc.tcp://localhost:4840' },
          tags: [],
        },
        'RUNNING',
      ),
      opcUaClient,
    );

    await expect(service.snapshot(datasourceId, projectId)).rejects.toThrow(
      'Stop the project before connecting to OPC UA from Designer',
    );
    expect(opcUaClient.read).not.toHaveBeenCalled();
  });

  it('only reads the requesting project tags on a shared connection', async () => {
    const prisma = prismaWith({
      id: datasourceId,
      type: 'SIMULATOR',
      tags: [],
    });
    const service = new DatasourcesService(prisma, opcUaClient);

    await service.snapshot(datasourceId, projectId);

    expect(prisma.datasource.findUnique).toHaveBeenCalledWith({
      where: { id: datasourceId },
      include: { tags: { where: { projectId }, orderBy: { name: 'asc' } } },
    });
  });

  it('returns typed simulated values for all datasource tags', async () => {
    const service = new DatasourcesService(
      {
        datasource: {
          findUnique: jest.fn().mockResolvedValue({
            id: datasourceId,
            type: 'SIMULATOR',
            tags: [
              {
                id: '40000000-0000-4000-8000-000000000001',
                externalId: 'running',
                name: 'Running',
                address: 'sim.running',
                dataType: 'BOOL',
                unit: null,
                config: { simulation: { value: true } },
              },
              {
                id: '40000000-0000-4000-8000-000000000002',
                externalId: 'speed',
                name: 'Speed',
                address: 'sim.speed',
                dataType: 'FLOAT',
                unit: 'rpm',
                config: { simulation: { mode: 'sawtooth', min: 10, max: 20 } },
              },
            ],
          }),
        },
        project: {
          findUnique: jest.fn().mockResolvedValue({ status: 'STOPPED' }),
        },
      } as unknown as PrismaService,
      opcUaClient,
    );

    const result = await service.snapshot(datasourceId, projectId);

    expect(result).toEqual(
      expect.objectContaining({
        datasourceId,
        projectId: '10000000-0000-4000-8000-000000000001',
        type: 'SIMULATOR',
        status: 'SIMULATED',
      }),
    );
    expect(result.values).toHaveLength(2);
    expect(result.values[0]).toEqual(
      expect.objectContaining({ value: true, quality: 'GOOD' }),
    );
    expect(result.values[1].value).toEqual(expect.any(Number));
    expect(result.values[1].value as number).toBeGreaterThanOrEqual(10);
    expect(result.values[1].value as number).toBeLessThanOrEqual(20);
  });

  it('reads OPC UA tag NodeIds into a live snapshot', async () => {
    jest.spyOn(opcUaClient, 'parseConfig').mockReturnValue({} as never);
    jest.spyOn(opcUaClient, 'read').mockResolvedValue([
      {
        nodeId: 'ns=2;s=Temperature',
        value: 42.5,
        quality: 'Good',
        timestamp: '2026-09-22T00:00:00.000Z',
      },
    ]);
    const service = new DatasourcesService(
      {
        datasource: {
          findUnique: jest.fn().mockResolvedValue({
            id: datasourceId,
            type: 'OPC_UA',
            config: { endpoint: 'opc.tcp://localhost:4840' },
            tags: [
              {
                id: '40000000-0000-4000-8000-000000000001',
                externalId: 'temperature',
                name: 'Temperature',
                address: 'ns=2;s=Temperature',
                dataType: 'DOUBLE',
                unit: '°C',
                config: {},
              },
            ],
          }),
        },
        project: {
          findUnique: jest.fn().mockResolvedValue({ status: 'STOPPED' }),
        },
      } as unknown as PrismaService,
      opcUaClient,
    );

    const result = await service.snapshot(datasourceId, projectId);

    expect(opcUaClient.read).toHaveBeenCalledWith({}, ['ns=2;s=Temperature']);
    expect(result).toEqual(
      expect.objectContaining({
        type: 'OPC_UA',
        status: 'LIVE',
        supported: true,
        values: [
          expect.objectContaining({
            address: 'ns=2;s=Temperature',
            value: 42.5,
            quality: 'Good',
          }),
        ],
      }),
    );
  });

  it('shares one OPC UA read between concurrent snapshot requests', async () => {
    jest.spyOn(opcUaClient, 'parseConfig').mockReturnValue({} as never);
    let resolveRead: (value: Array<Record<string, unknown>>) => void = () =>
      undefined;
    jest.spyOn(opcUaClient, 'read').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRead = resolve as typeof resolveRead;
        }) as never,
    );
    const findUnique = jest.fn().mockResolvedValue({
      id: datasourceId,
      type: 'OPC_UA',
      config: { endpoint: 'opc.tcp://localhost:4840' },
      tags: [
        {
          id: '40000000-0000-4000-8000-000000000001',
          externalId: 'temperature',
          name: 'Temperature',
          address: 'ns=2;s=Temperature',
          dataType: 'DOUBLE',
          unit: '°C',
          config: {},
        },
      ],
    });
    const service = new DatasourcesService(
      {
        datasource: { findUnique },
        project: {
          findUnique: jest.fn().mockResolvedValue({ status: 'STOPPED' }),
        },
      } as unknown as PrismaService,
      opcUaClient,
    );

    const first = service.snapshot(datasourceId, projectId);
    const second = service.snapshot(datasourceId, projectId);
    await new Promise((resolve) => setImmediate(resolve));
    resolveRead([
      {
        nodeId: 'ns=2;s=Temperature',
        value: 42.5,
        quality: 'Good',
        timestamp: '2026-09-22T00:00:00.000Z',
      },
    ]);

    await expect(Promise.all([first, second])).resolves.toHaveLength(2);
    expect(findUnique).toHaveBeenCalledTimes(1);
    expect(opcUaClient.read).toHaveBeenCalledTimes(1);
  });

  it('serves repeated snapshots from the short-lived cache', async () => {
    jest.spyOn(opcUaClient, 'parseConfig').mockReturnValue({} as never);
    jest.spyOn(opcUaClient, 'read').mockResolvedValue([
      {
        nodeId: 'ns=2;s=Temperature',
        value: 42.5,
        quality: 'Good',
        timestamp: '2026-09-22T00:00:00.000Z',
      },
    ]);
    const findUnique = jest.fn().mockResolvedValue({
      id: datasourceId,
      type: 'OPC_UA',
      config: { endpoint: 'opc.tcp://localhost:4840' },
      tags: [
        {
          id: '40000000-0000-4000-8000-000000000001',
          externalId: 'temperature',
          name: 'Temperature',
          address: 'ns=2;s=Temperature',
          dataType: 'DOUBLE',
          unit: '°C',
          config: {},
        },
      ],
    });
    const service = new DatasourcesService(
      {
        datasource: { findUnique },
        project: {
          findUnique: jest.fn().mockResolvedValue({ status: 'STOPPED' }),
        },
      } as unknown as PrismaService,
      opcUaClient,
    );

    await service.snapshot(datasourceId, projectId);
    await service.snapshot(datasourceId, projectId);

    expect(findUnique).toHaveBeenCalledTimes(1);
    expect(opcUaClient.read).toHaveBeenCalledTimes(1);
  });

  it('browses OPC UA nodes from the requested parent', async () => {
    const config = { endpoint: 'opc.tcp://localhost:4840' };
    const nodes = [
      {
        nodeId: 'ns=2;s=Temperature',
        browseName: '2:Temperature',
        displayName: 'Temperature',
        nodeClass: 'Variable',
        dataType: 'ns=0;i=11',
        dataTypeNodeId: 'ns=0;i=11',
        accessLevel: 3,
        readable: true,
        writable: true,
        hasChildren: false,
        path: ['Temperature'],
      },
    ];
    jest.spyOn(opcUaClient, 'parseConfig').mockReturnValue(config as never);
    jest.spyOn(opcUaClient, 'browse').mockResolvedValue({
      nodes,
      truncated: false,
    });
    const service = new DatasourcesService(
      {
        datasource: {
          findUnique: jest.fn().mockResolvedValue({
            id: datasourceId,
            type: 'OPC_UA',
            config,
          }),
        },
      } as unknown as PrismaService,
      opcUaClient,
    );

    await expect(
      service.browse(datasourceId, 'ns=2;s=Devices'),
    ).resolves.toEqual({
      datasourceId,
      nodeId: 'ns=2;s=Devices',
      parentNodeId: 'ns=2;s=Devices',
      recursive: false,
      truncated: false,
      nodes,
    });
    expect(opcUaClient.browse).toHaveBeenCalledWith(
      config,
      'ns=2;s=Devices',
      false,
    );
  });

  it('rejects node browsing for non-OPC UA datasources', async () => {
    const service = new DatasourcesService(
      {
        datasource: {
          findUnique: jest.fn().mockResolvedValue({
            id: datasourceId,
            type: 'SIMULATOR',
            config: {},
          }),
        },
      } as unknown as PrismaService,
      opcUaClient,
    );

    await expect(service.browse(datasourceId)).rejects.toThrow(
      'Node browsing is available only for OPC_UA datasources',
    );
  });
});

describe('DatasourcesService credential handling', () => {
  const opcUaClient = {
    release: jest.fn().mockResolvedValue(undefined),
  } as unknown as OpcUaClientService;
  const current = {
    id: datasourceId,
    name: 'Line 1',
    type: 'OPC_UA',
    config: {
      endpoint: 'opc.tcp://plc-a:4840',
      authentication: { type: 'username', username: 'u', password: 'secret' },
    },
  };

  function serviceWithUpdate(update: jest.Mock) {
    return new DatasourcesService(
      {
        datasource: {
          findUniqueOrThrow: jest.fn().mockResolvedValue(current),
          findMany: jest.fn().mockResolvedValue([]),
          update,
        },
      } as unknown as PrismaService,
      opcUaClient,
    );
  }

  it('keeps stored secrets when the endpoint is unchanged', async () => {
    const update = jest.fn().mockResolvedValue(current);
    await serviceWithUpdate(update).update(datasourceId, {
      config: {
        endpoint: 'opc.tcp://plc-a:4840',
        authentication: { type: 'username', username: 'u' },
      },
    });
    expect(update.mock.calls[0][0].data.config.authentication.password).toBe(
      'secret',
    );
  });

  it('drops stored secrets when the endpoint changes', async () => {
    const update = jest.fn().mockResolvedValue(current);
    await serviceWithUpdate(update).update(datasourceId, {
      config: {
        endpoint: 'opc.tcp://attacker:4840',
        authentication: { type: 'username', username: 'u' },
      },
    });
    expect(
      update.mock.calls[0][0].data.config.authentication.password,
    ).toBeUndefined();
  });

  it('releases the shared OPC UA session when the config changes', async () => {
    const update = jest.fn().mockResolvedValue(current);
    await serviceWithUpdate(update).update(datasourceId, {
      config: { endpoint: 'opc.tcp://plc-b:4840' },
    });
    expect(opcUaClient.release).toHaveBeenCalledWith(current.config);
  });
});

describe('DatasourcesService delete', () => {
  it('deletes the connection even when several projects use it', async () => {
    const release = jest.fn().mockResolvedValue(undefined);
    const del = jest
      .fn()
      .mockResolvedValue({ id: datasourceId, config: { endpoint: 'x' } });
    const service = new DatasourcesService(
      { datasource: { delete: del } } as unknown as PrismaService,
      { release } as unknown as OpcUaClientService,
    );

    await service.remove(datasourceId);

    expect(del).toHaveBeenCalledWith({ where: { id: datasourceId } });
    expect(release).toHaveBeenCalledWith({ endpoint: 'x' });
  });

  it('groups the tags and bindings a delete would remove by project', async () => {
    const service = new DatasourcesService(
      {
        datasource: {
          findUnique: jest
            .fn()
            .mockResolvedValue({ id: datasourceId, name: 'Line 1' }),
        },
        tag: {
          findMany: jest.fn().mockResolvedValue([
            {
              projectId: 'p2',
              project: { name: 'B' },
              _count: { bindings: 1 },
            },
            {
              projectId: 'p1',
              project: { name: 'A' },
              _count: { bindings: 2 },
            },
            {
              projectId: 'p1',
              project: { name: 'A' },
              _count: { bindings: 0 },
            },
          ]),
        },
      } as unknown as PrismaService,
      {} as OpcUaClientService,
    );

    await expect(service.usage(datasourceId)).resolves.toEqual({
      datasourceId,
      name: 'Line 1',
      tagCount: 3,
      bindingCount: 3,
      projects: [
        { id: 'p1', name: 'A', tagCount: 2, bindingCount: 2 },
        { id: 'p2', name: 'B', tagCount: 1, bindingCount: 1 },
      ],
    });
  });
});
