import { PrismaService } from '../../database/prisma.service';
import { DatasourcesService } from '../datasources/datasources.service';
import type { RuntimeStoreService } from '../runtime-store/runtime-store.service';
import { ProjectImagesService } from './project-images.service';
import { ProjectsService } from './projects.service';

const projectId = '10000000-0000-4000-8000-000000000001';

describe('ProjectsService connections', () => {
  it('releases the deleted project own connections after the cascade', async () => {
    const connections = [{ id: 'd', config: { endpoint: 'opc.tcp://plc' } }];
    const findMany = jest.fn().mockResolvedValue(connections);
    const remove = jest
      .fn()
      .mockResolvedValue({ id: projectId, thumbnailUrl: null });
    const releaseConnections = jest.fn().mockResolvedValue(undefined);
    const drop = jest.fn().mockResolvedValue(undefined);
    const prisma = {
      datasource: { findMany },
      project: { delete: remove },
      $transaction: (fn: (tx: unknown) => Promise<unknown>) => fn(prisma),
    };
    const service = new ProjectsService(
      prisma as unknown as PrismaService,
      {
        remove: jest.fn().mockResolvedValue(undefined),
      } as unknown as ProjectImagesService,
      { releaseConnections } as unknown as DatasourcesService,
      undefined,
      { drop } as unknown as RuntimeStoreService,
    );
    await service.remove(projectId);
    // The runtime schema (accounts) is dropped in the same transaction.
    expect(drop).toHaveBeenCalledWith(projectId, prisma);
    expect(findMany).toHaveBeenCalledWith({
      where: { projectId },
      select: { id: true, config: true },
    });
    expect(releaseConnections).toHaveBeenCalledWith(connections, projectId);
  });
  it('lists only the project own tags', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new ProjectsService(
      { tag: { findMany } } as unknown as PrismaService,
      {} as ProjectImagesService,
    );

    await service.tags(projectId);

    expect(findMany).toHaveBeenCalledWith({ where: { projectId } });
  });
});

describe('ProjectsService tag list', () => {
  const dsA = '20000000-0000-4000-8000-00000000000a';
  const dsB = '20000000-0000-4000-8000-00000000000b';

  it('summarizes tag counts per connection ordered by connection name', async () => {
    const groupBy = jest.fn().mockResolvedValue([
      { datasourceId: dsA, _count: { _all: 3 } },
      { datasourceId: dsB, _count: { _all: 2 } },
    ]);
    const count = jest.fn();
    const findMany = jest.fn().mockResolvedValue([
      { id: dsA, name: 'Zeta PLC' },
      { id: dsB, name: 'Alpha PLC' },
    ]);
    const service = new ProjectsService(
      {
        tag: { groupBy, count },
        datasource: { findMany },
      } as unknown as PrismaService,
      {} as ProjectImagesService,
    );

    await expect(service.tagSummary(projectId, {})).resolves.toEqual({
      total: 5,
      matched: 5,
      groups: [
        { datasourceId: dsB, name: 'Alpha PLC', count: 2 },
        { datasourceId: dsA, name: 'Zeta PLC', count: 3 },
      ],
    });
    expect(groupBy.mock.calls[0][0].where).toEqual({ projectId });
    // Without a search the matched count is the project total.
    expect(count).not.toHaveBeenCalled();
  });

  it('filters the summary by name, type or connection and counts the project total', async () => {
    const groupBy = jest.fn().mockResolvedValue([]);
    const count = jest.fn().mockResolvedValue(42);
    const findMany = jest.fn();
    const service = new ProjectsService(
      {
        tag: { groupBy, count },
        datasource: { findMany },
      } as unknown as PrismaService,
      {} as ProjectImagesService,
    );

    await expect(service.tagSummary(projectId, { q: 'temp' })).resolves.toEqual(
      { total: 42, matched: 0, groups: [] },
    );
    const contains = { contains: 'temp', mode: 'insensitive' };
    expect(groupBy.mock.calls[0][0].where).toEqual({
      projectId,
      OR: [
        { name: contains },
        { dataType: contains },
        { datasource: { name: contains } },
      ],
    });
    expect(count).toHaveBeenCalledWith({ where: { projectId } });
    expect(findMany).not.toHaveBeenCalled();
  });

  it('pages one connection without the config column', async () => {
    const items = [{ id: 't1', name: 'A' }];
    const findMany = jest.fn().mockReturnValue('find');
    const count = jest.fn().mockReturnValue('count');
    const $transaction = jest.fn().mockResolvedValue([items, 250]);
    const service = new ProjectsService(
      { tag: { findMany, count }, $transaction } as unknown as PrismaService,
      {} as ProjectImagesService,
    );

    await expect(
      service.tagPage(projectId, {
        datasourceId: dsA,
        offset: 200,
        limit: 100,
      }),
    ).resolves.toEqual({ items, total: 250, offset: 200, limit: 100 });
    const args = findMany.mock.calls[0][0];
    expect(args.where).toEqual({
      projectId,
      datasource: {
        OR: [{ id: dsA }, { legacyIds: { some: { legacyId: dsA } } }],
      },
    });
    expect(args.select.config).toBeUndefined();
    expect(args.orderBy).toEqual([{ name: 'asc' }, { id: 'asc' }]);
    expect(args.skip).toBe(200);
    expect(args.take).toBe(100);
    expect(count).toHaveBeenCalledWith({ where: args.where });
    expect($transaction).toHaveBeenCalledWith(['find', 'count']);
  });
});
