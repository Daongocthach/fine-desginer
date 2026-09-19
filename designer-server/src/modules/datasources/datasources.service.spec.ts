import { PrismaService } from '../../database/prisma.service';
import { DatasourcesService } from './datasources.service';

const datasourceId = '30000000-0000-4000-8000-000000000001';

describe('DatasourcesService', () => {
  it('reports a simulator as ready without attempting a network connection', async () => {
    const findUnique = jest.fn().mockResolvedValue({
      id: datasourceId,
      name: 'Local simulator',
      type: 'simulator',
      status: 'ACTIVE',
      _count: { tags: 3 },
    });
    const service = new DatasourcesService({
      datasource: { findUnique },
    } as unknown as PrismaService);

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
    const service = new DatasourcesService({
      datasource: {
        findUnique: jest.fn().mockResolvedValue({
          id: datasourceId,
          name: 'PLC',
          type: 'MODBUS_TCP',
          status: 'ACTIVE',
          _count: { tags: 1 },
        }),
      },
    } as unknown as PrismaService);

    await expect(service.testConnection(datasourceId)).resolves.toEqual(
      expect.objectContaining({
        connected: false,
        supported: false,
        status: 'UNSUPPORTED',
      }),
    );
  });

  it('returns typed simulated values for all datasource tags', async () => {
    const service = new DatasourcesService({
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
    } as unknown as PrismaService);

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
});
