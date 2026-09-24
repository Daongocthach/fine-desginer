import { PrismaService } from '../../database/prisma.service';
import { DatasourcesService } from './datasources.service';
import { OpcUaClientService } from './opc-ua-client.service';

const datasourceId = '30000000-0000-4000-8000-000000000001';

describe('DatasourcesService', () => {
  const opcUaClient = {
    parseConfig: jest.fn(),
    testConnection: jest.fn(),
    read: jest.fn(),
    browse: jest.fn(),
  } as unknown as OpcUaClientService;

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

  it('returns typed simulated values for all datasource tags', async () => {
    const service = new DatasourcesService(
      {
        datasource: {
          findUnique: jest.fn().mockResolvedValue({
            id: datasourceId,
            gateway: { projectId: '10000000-0000-4000-8000-000000000001' },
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
      } as unknown as PrismaService,
      opcUaClient,
    );

    const result = await service.snapshot(datasourceId);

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
            gateway: { projectId: '10000000-0000-4000-8000-000000000001' },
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
      } as unknown as PrismaService,
      opcUaClient,
    );

    const result = await service.snapshot(datasourceId);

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
