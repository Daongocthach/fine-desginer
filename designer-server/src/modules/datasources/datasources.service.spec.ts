import { ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { DatasourcesService } from './datasources.service';
import { OpcUaClientService } from './opc-ua-client.service';
import { TagMetadataCache } from './tag-metadata-cache.service';
import { TagValueStore } from './tag-value-store.service';

const datasourceId = '30000000-0000-4000-8000-000000000001';
const projectA = '10000000-0000-4000-8000-00000000000a';
const projectB = '10000000-0000-4000-8000-00000000000b';

/**
 * Prisma mock whose `datasource.findFirst` only returns `row` for its owner,
 * like the real `where: { id, projectId }` filter.
 */
function ownedFindFirst(row: Record<string, unknown> | null, owner = projectA) {
  return jest.fn(({ where }: { where: { id: string; projectId: string } }) =>
    Promise.resolve(
      row && where.id === datasourceId && where.projectId === owner
        ? row
        : null,
    ),
  );
}

describe('DatasourcesService', () => {
  const opcUaClient = {
    parseConfig: jest.fn(),
    testConnection: jest.fn(),
    read: jest.fn(),
    browse: jest.fn(),
    browsePage: jest.fn(),
    release: jest.fn(),
  } as unknown as OpcUaClientService;
  const project = {
    findUnique: jest.fn().mockResolvedValue({ id: projectA }),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('lists only the connections of the requested project', async () => {
    const findMany = jest.fn().mockResolvedValue([
      {
        id: datasourceId,
        projectId: projectA,
        name: 'Line 1',
        config: {
          endpoint: 'opc.tcp://plc:4840',
          authentication: { type: 'username', username: 'u', password: 's' },
        },
        _count: { tags: 2 },
      },
    ]);
    const service = new DatasourcesService(
      { project, datasource: { findMany } } as unknown as PrismaService,
      opcUaClient,
    );

    const result = await service.findAll(projectA);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { projectId: projectA } }),
    );
    expect(result).toHaveLength(1);
    expect(result[0]).not.toHaveProperty('projectCount');
    expect(JSON.stringify(result)).not.toContain('"s"');
  });

  it('answers 404 when listing connections of a missing project', async () => {
    const service = new DatasourcesService(
      {
        project: { findUnique: jest.fn().mockResolvedValue(null) },
        datasource: { findMany: jest.fn() },
      } as unknown as PrismaService,
      opcUaClient,
    );
    await expect(service.findAll(projectA)).rejects.toThrow(
      'Project not found',
    );
  });

  it('creates the connection in the route project', async () => {
    const create = jest
      .fn()
      .mockImplementation(({ data }: { data: unknown }) =>
        Promise.resolve({ id: datasourceId, ...(data as object) }),
      );
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new DatasourcesService(
      { project, datasource: { findMany, create } } as unknown as PrismaService,
      opcUaClient,
    );

    await service.create(projectA, {
      externalId: 'line-1',
      name: 'Line 1',
      type: 'opc_ua',
      config: { endpoint: 'opc.tcp://localhost:4840' },
    });

    expect(create.mock.calls[0][0].data).toEqual(
      expect.objectContaining({ projectId: projectA, type: 'OPC_UA' }),
    );
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ projectId: projectA }),
      }),
    );
  });

  it('rejects a duplicate connection name within the project', async () => {
    const service = new DatasourcesService(
      {
        project,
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
      service.create(projectA, {
        externalId: 'line-2',
        name: '  LINE 1  ',
        type: 'OPC_UA',
        config: { endpoint: 'opc.tcp://localhost:4841' },
      }),
    ).rejects.toThrow('Connection name already exists');
  });

  it('rejects a duplicate endpoint within the project across protocols', async () => {
    const service = new DatasourcesService(
      {
        project,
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
      service.create(projectA, {
        externalId: 'broker-2',
        name: 'Broker 2',
        type: 'MQTT',
        config: { endpoint: 'mqtt://localhost:1883' },
      }),
    ).rejects.toThrow('Connection endpoint already exists');
  });

  it('hides connections of another project behind 404 on every id route', async () => {
    const row = {
      id: datasourceId,
      projectId: projectA,
      name: 'Line 1',
      type: 'OPC_UA',
      status: 'ACTIVE',
      config: { endpoint: 'opc.tcp://plc:4840' },
      _count: { tags: 1 },
    };
    const update = jest.fn();
    const del = jest.fn();
    const service = new DatasourcesService(
      {
        project,
        datasource: {
          findFirst: ownedFindFirst(row),
          findMany: jest.fn().mockResolvedValue([]),
          update,
          delete: del,
        },
        tag: { findMany: jest.fn().mockResolvedValue([]) },
      } as unknown as PrismaService,
      opcUaClient,
    );

    const calls: Array<() => Promise<unknown>> = [
      () => service.findOne(projectB, datasourceId),
      () => service.update(projectB, datasourceId, { name: 'X' }),
      () => service.remove(projectB, datasourceId, true),
      () => service.usage(projectB, datasourceId),
      () => service.testConnection(projectB, datasourceId),
      () => service.browse(projectB, datasourceId),
      () => service.readNodes(projectB, datasourceId, ['ns=2;s=A']),
      () => service.opcUaConfig(projectB, datasourceId),
    ];
    for (const call of calls) {
      await expect(call()).rejects.toBeInstanceOf(NotFoundException);
    }
    expect(update).not.toHaveBeenCalled();
    expect(del).not.toHaveBeenCalled();
    expect(opcUaClient.testConnection).not.toHaveBeenCalled();
    expect(opcUaClient.browsePage).not.toHaveBeenCalled();
    expect(opcUaClient.read).not.toHaveBeenCalled();

    // The owner still reaches it.
    await expect(service.findOne(projectA, datasourceId)).resolves.toEqual(
      expect.objectContaining({ id: datasourceId }),
    );
  });

  it('reports a simulator as ready without attempting a network connection', async () => {
    const findFirst = ownedFindFirst({
      id: datasourceId,
      name: 'Local simulator',
      type: 'simulator',
      status: 'ACTIVE',
      _count: { tags: 3 },
    });
    const service = new DatasourcesService(
      { datasource: { findFirst } } as unknown as PrismaService,
      opcUaClient,
    );

    const result = await service.testConnection(projectA, datasourceId);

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
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: datasourceId, projectId: projectA },
      }),
    );
  });

  it('does not claim PLC protocols are connected before drivers exist', async () => {
    const service = new DatasourcesService(
      {
        datasource: {
          findFirst: ownedFindFirst({
            id: datasourceId,
            name: 'PLC',
            type: 'MQTT',
            status: 'ACTIVE',
            _count: { tags: 1 },
          }),
        },
      } as unknown as PrismaService,
      opcUaClient,
    );

    await expect(
      service.testConnection(projectA, datasourceId),
    ).resolves.toEqual(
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
          findFirst: ownedFindFirst({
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

    await expect(
      service.testConnection(projectA, datasourceId),
    ).resolves.toEqual(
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
          findFirst: ownedFindFirst({
            id: datasourceId,
            type: 'OPC_UA',
            config,
          }),
        },
      } as unknown as PrismaService,
      opcUaClient,
    );

    await expect(
      service.browse(projectA, datasourceId, 'ns=2;s=Devices', false, {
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
          findFirst: ownedFindFirst({
            id: datasourceId,
            type: 'SIMULATOR',
            config: {},
          }),
        },
      } as unknown as PrismaService,
      opcUaClient,
    );

    await expect(service.browse(projectA, datasourceId)).rejects.toThrow(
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
          findFirst: ownedFindFirst({
            id: datasourceId,
            type: 'OPC_UA',
            config,
          }),
        },
      } as unknown as PrismaService,
      opcUaClient,
    );

    await expect(
      service.readNodes(projectA, datasourceId, [
        'ns=2;s=Temperature',
        'ns=2;s=Temperature',
      ]),
    ).resolves.toEqual(expect.objectContaining({ datasourceId, values }));
    expect(opcUaClient.read).toHaveBeenCalledWith(config, [
      'ns=2;s=Temperature',
    ]);
  });

  it('rejects node reads for missing or non-OPC UA datasources', async () => {
    const findFirst = jest
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: datasourceId, type: 'MQTT', config: {} });
    const service = new DatasourcesService(
      { datasource: { findFirst } } as unknown as PrismaService,
      opcUaClient,
    );

    await expect(
      service.readNodes(projectA, datasourceId, ['ns=2;s=A']),
    ).rejects.toThrow('Datasource not found');
    await expect(
      service.readNodes(projectA, datasourceId, ['ns=2;s=A']),
    ).rejects.toThrow('Node reading is available only for OPC_UA datasources');
  });

  it('releases connections of a deleted project and never throws', async () => {
    const release = jest
      .fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue(undefined);
    const tagValues = { clear: jest.fn().mockResolvedValue(undefined) };
    const tagMetadata = { invalidate: jest.fn() };
    const service = new DatasourcesService(
      {} as PrismaService,
      { release } as unknown as OpcUaClientService,
      tagValues as unknown as TagValueStore,
      tagMetadata as unknown as TagMetadataCache,
    );

    await expect(
      service.releaseConnections(
        [
          { id: 'a', config: { endpoint: 'x' } },
          { id: 'b', config: { endpoint: 'y' } },
        ],
        projectA,
      ),
    ).resolves.toBeUndefined();
    expect(release).toHaveBeenCalledTimes(2);
    expect(tagValues.clear).toHaveBeenCalledWith('b');
    expect(tagMetadata.invalidate).toHaveBeenCalledWith(projectA);
  });
  it('finds an HTTP_API datasource by name within the project', async () => {
    const findFirst = jest.fn().mockResolvedValue({
      id: datasourceId,
      projectId: projectA,
      name: 'running_products',
      type: 'HTTP_API',
      config: { url: 'https://factory.local/api' },
    });
    const service = new DatasourcesService(
      {
        project: { findUnique: jest.fn().mockResolvedValue({ id: projectA }) },
        datasource: { findFirst },
      } as unknown as PrismaService,
      {} as OpcUaClientService,
    );

    const result = await service.findHttpApi(projectA, 'running_products');

    expect(findFirst).toHaveBeenCalledWith({
      where: { projectId: projectA, type: 'HTTP_API', name: 'running_products' },
    });
    expect(result).toEqual(expect.objectContaining({ id: datasourceId }));
  });

  it('throws 404 when no HTTP_API datasource has that name in the project', async () => {
    const service = new DatasourcesService(
      {
        project: { findUnique: jest.fn().mockResolvedValue({ id: projectA }) },
        datasource: { findFirst: jest.fn().mockResolvedValue(null) },
      } as unknown as PrismaService,
      {} as OpcUaClientService,
    );

    await expect(service.findHttpApi(projectA, 'missing')).rejects.toThrow(
      new NotFoundException('HTTP API "missing" not found'),
    );
  });
});

describe('DatasourcesService credential handling', () => {
  const opcUaClient = {
    release: jest.fn().mockResolvedValue(undefined),
  } as unknown as OpcUaClientService;
  const current = {
    id: datasourceId,
    projectId: projectA,
    name: 'Line 1',
    type: 'OPC_UA',
    config: {
      endpoint: 'opc.tcp://plc-a:4840',
      authentication: { type: 'username', username: 'u', password: 'secret' },
    },
  };

  function serviceWithUpdate(update: jest.Mock, findMany = jest.fn()) {
    findMany.mockResolvedValue([]);
    return new DatasourcesService(
      {
        datasource: {
          findFirst: ownedFindFirst(current),
          findMany,
          update,
        },
      } as unknown as PrismaService,
      opcUaClient,
    );
  }

  it('keeps stored secrets when the endpoint is unchanged', async () => {
    const update = jest.fn().mockResolvedValue(current);
    await serviceWithUpdate(update).update(projectA, datasourceId, {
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
    await serviceWithUpdate(update).update(projectA, datasourceId, {
      config: {
        endpoint: 'opc.tcp://attacker:4840',
        authentication: { type: 'username', username: 'u' },
      },
    });
    expect(
      update.mock.calls[0][0].data.config.authentication.password,
    ).toBeUndefined();
  });

  it('checks uniqueness against the project only, excluding itself', async () => {
    const update = jest.fn().mockResolvedValue(current);
    const findMany = jest.fn();
    await serviceWithUpdate(update, findMany).update(projectA, datasourceId, {
      name: 'Line 2',
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { projectId: projectA, id: { not: datasourceId } },
      }),
    );
  });

  it('releases the shared OPC UA session when the config changes', async () => {
    const update = jest.fn().mockResolvedValue(current);
    await serviceWithUpdate(update).update(projectA, datasourceId, {
      config: { endpoint: 'opc.tcp://plc-b:4840' },
    });
    expect(opcUaClient.release).toHaveBeenCalledWith(current.config);
  });

  it('forgets stored live values when the connection changes', async () => {
    const tagValues = { clear: jest.fn().mockResolvedValue(undefined) };
    const service = new DatasourcesService(
      {
        datasource: {
          findFirst: ownedFindFirst(current),
          findMany: jest.fn().mockResolvedValue([]),
          update: jest.fn().mockResolvedValue(current),
        },
      } as unknown as PrismaService,
      opcUaClient,
      tagValues as unknown as TagValueStore,
    );

    await service.update(projectA, datasourceId, {
      config: { endpoint: 'opc.tcp://plc-b:4840' },
    });

    expect(tagValues.clear).toHaveBeenCalledWith(datasourceId);
  });
});

describe('DatasourcesService delete', () => {
  function deleteService(
    project: { name: string; status: string; publishedAt: Date | null },
    tagCount = 1,
  ) {
    const release = jest.fn().mockResolvedValue(undefined);
    const del = jest
      .fn()
      .mockResolvedValue({ id: datasourceId, config: { endpoint: 'x' } });
    const tagFindMany = jest.fn().mockResolvedValue(
      Array.from({ length: tagCount }, () => ({
        projectId: projectA,
        project,
        _count: { bindings: 1 },
      })),
    );
    const service = new DatasourcesService(
      {
        datasource: {
          delete: del,
          findFirst: ownedFindFirst({ id: datasourceId, name: 'Line 1' }),
        },
        tag: { findMany: tagFindMany },
      } as unknown as PrismaService,
      { release } as unknown as OpcUaClientService,
    );
    return { service, del, release, tagFindMany };
  }

  it('deletes a connection of a stopped project', async () => {
    const { service, del, release, tagFindMany } = deleteService({
      name: 'A',
      status: 'STOPPED',
      publishedAt: null,
    });
    await service.remove(projectA, datasourceId);
    expect(del).toHaveBeenCalledWith({ where: { id: datasourceId } });
    expect(release).toHaveBeenCalledWith({ endpoint: 'x' });
    expect(tagFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { datasourceId, projectId: projectA },
      }),
    );
  });

  it('refuses to delete a connection of a running project, even with force', async () => {
    const { service, del } = deleteService({
      name: 'A',
      status: 'RUNNING',
      publishedAt: new Date(),
    });
    await expect(
      service.remove(projectA, datasourceId, true),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(del).not.toHaveBeenCalled();
  });

  it('deletes a connection of a published project only with force', async () => {
    const { service, del } = deleteService({
      name: 'A',
      status: 'STOPPED',
      publishedAt: new Date(),
    });
    await expect(service.remove(projectA, datasourceId)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(del).not.toHaveBeenCalled();
    await service.remove(projectA, datasourceId, true);
    expect(del).toHaveBeenCalledTimes(1);
  });

  it('counts the tags and bindings a delete would remove', async () => {
    const { service } = deleteService(
      { name: 'A', status: 'STOPPED', publishedAt: new Date() },
      3,
    );
    await expect(service.usage(projectA, datasourceId)).resolves.toEqual({
      datasourceId,
      name: 'Line 1',
      tagCount: 3,
      bindingCount: 3,
      projects: [
        {
          id: projectA,
          name: 'A',
          status: 'STOPPED',
          published: true,
          tagCount: 3,
          bindingCount: 3,
        },
      ],
    });
  });

});
