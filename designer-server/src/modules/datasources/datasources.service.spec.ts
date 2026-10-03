import { ConflictException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { DatasourcesService } from './datasources.service';
import { OpcUaClientService } from './opc-ua-client.service';
import { TagValueStore } from './tag-value-store.service';

const datasourceId = '30000000-0000-4000-8000-000000000001';

describe('DatasourcesService', () => {
  const opcUaClient = {
    parseConfig: jest.fn(),
    testConnection: jest.fn(),
    read: jest.fn(),
    browse: jest.fn(),
    browsePage: jest.fn(),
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
    jest.spyOn(opcUaClient, 'browsePage').mockResolvedValue({
      nodes,
      offset: 200,
      total: 50_000,
      nextOffset: 400,
      truncated: false,
      loadedAt: 1,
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
      service.browse(datasourceId, 'ns=2;s=Devices', false, {
        offset: 200,
        limit: 200,
      }),
    ).resolves.toEqual({
      datasourceId,
      nodeId: 'ns=2;s=Devices',
      parentNodeId: 'ns=2;s=Devices',
      recursive: false,
      truncated: false,
      nodes,
      total: 50_000,
      offset: 200,
      nextCursor: 400,
      loadedAt: 1,
    });
    expect(opcUaClient.browsePage).toHaveBeenCalledWith(
      config,
      'ns=2;s=Devices',
      { offset: 200, limit: 200 },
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

  it('reads node values straight from an OPC UA connection, once per NodeId', async () => {
    const config = { endpoint: 'opc.tcp://localhost:4840' };
    const values = [
      {
        nodeId: 'ns=2;s=Temperature',
        value: 21.5,
        quality: 'Good',
        timestamp: '2026-10-03T00:00:00.000Z',
      },
    ];
    jest.spyOn(opcUaClient, 'parseConfig').mockReturnValue(config as never);
    jest.spyOn(opcUaClient, 'read').mockResolvedValue(values);
    const service = new DatasourcesService(
      {
        datasource: {
          findUnique: jest
            .fn()
            .mockResolvedValue({ id: datasourceId, type: 'OPC_UA', config }),
        },
      } as unknown as PrismaService,
      opcUaClient,
    );

    await expect(
      service.readNodes(datasourceId, [
        'ns=2;s=Temperature',
        'ns=2;s=Temperature',
      ]),
    ).resolves.toEqual(expect.objectContaining({ datasourceId, values }));
    expect(opcUaClient.read).toHaveBeenCalledWith(config, [
      'ns=2;s=Temperature',
    ]);
  });

  it('rejects node reads for missing or non-OPC UA datasources', async () => {
    const findUnique = jest
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: datasourceId, type: 'MQTT', config: {} });
    const service = new DatasourcesService(
      { datasource: { findUnique } } as unknown as PrismaService,
      opcUaClient,
    );

    await expect(service.readNodes(datasourceId, ['ns=2;s=A'])).rejects.toThrow(
      'Datasource not found',
    );
    await expect(service.readNodes(datasourceId, ['ns=2;s=A'])).rejects.toThrow(
      'Node reading is available only for OPC_UA datasources',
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

  it('forgets stored live values when the connection changes', async () => {
    const tagValues = { clear: jest.fn().mockResolvedValue(undefined) };
    const service = new DatasourcesService(
      {
        datasource: {
          findUniqueOrThrow: jest.fn().mockResolvedValue(current),
          findMany: jest.fn().mockResolvedValue([]),
          update: jest.fn().mockResolvedValue(current),
        },
      } as unknown as PrismaService,
      opcUaClient,
      tagValues as unknown as TagValueStore,
    );

    await service.update(datasourceId, {
      config: { endpoint: 'opc.tcp://plc-b:4840' },
    });

    expect(tagValues.clear).toHaveBeenCalledWith(datasourceId);
  });
});

describe('DatasourcesService delete', () => {
  function deleteService(
    projects: Array<{ name: string; status: string; publishedAt: Date | null }>,
  ) {
    const release = jest.fn().mockResolvedValue(undefined);
    const del = jest
      .fn()
      .mockResolvedValue({ id: datasourceId, config: { endpoint: 'x' } });
    const service = new DatasourcesService(
      {
        datasource: {
          delete: del,
          findUnique: jest
            .fn()
            .mockResolvedValue({ id: datasourceId, name: 'Line 1' }),
        },
        tag: {
          findMany: jest.fn().mockResolvedValue(
            projects.map((project, index) => ({
              projectId: `p${index}`,
              project,
              _count: { bindings: 1 },
            })),
          ),
        },
      } as unknown as PrismaService,
      { release } as unknown as OpcUaClientService,
    );
    return { service, del, release };
  }

  it('deletes the connection even when several stopped projects use it', async () => {
    const { service, del, release } = deleteService([
      { name: 'A', status: 'STOPPED', publishedAt: null },
      { name: 'B', status: 'STOPPED', publishedAt: null },
    ]);
    await service.remove(datasourceId);
    expect(del).toHaveBeenCalledWith({ where: { id: datasourceId } });
    expect(release).toHaveBeenCalledWith({ endpoint: 'x' });
  });

  it('refuses to delete a connection a running project uses, even with force', async () => {
    const { service, del } = deleteService([
      { name: 'A', status: 'RUNNING', publishedAt: new Date() },
    ]);
    await expect(service.remove(datasourceId, true)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(del).not.toHaveBeenCalled();
  });

  it('deletes a connection of a published project only with force', async () => {
    const { service, del } = deleteService([
      { name: 'A', status: 'STOPPED', publishedAt: new Date() },
    ]);
    await expect(service.remove(datasourceId)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(del).not.toHaveBeenCalled();
    await service.remove(datasourceId, true);
    expect(del).toHaveBeenCalledTimes(1);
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
              project: { name: 'B', status: 'RUNNING', publishedAt: null },
              _count: { bindings: 1 },
            },
            {
              projectId: 'p1',
              project: {
                name: 'A',
                status: 'STOPPED',
                publishedAt: new Date(),
              },
              _count: { bindings: 2 },
            },
            {
              projectId: 'p1',
              project: {
                name: 'A',
                status: 'STOPPED',
                publishedAt: new Date(),
              },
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
        {
          id: 'p1',
          name: 'A',
          status: 'STOPPED',
          published: true,
          tagCount: 2,
          bindingCount: 2,
        },
        {
          id: 'p2',
          name: 'B',
          status: 'RUNNING',
          published: false,
          tagCount: 1,
          bindingCount: 1,
        },
      ],
    });
  });
});
