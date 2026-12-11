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
    let committed = false;
    const drop = jest.fn(async () => {
      expect(committed).toBe(true);
    });
    const prisma = {
      datasource: { findMany },
      project: { delete: remove },
      $transaction: async (fn: (tx: unknown) => Promise<unknown>) => {
        const result = await fn(prisma);
        committed = true;
        return result;
      },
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
    // Filesystem cleanup starts only after the Postgres transaction commits.
    expect(drop).toHaveBeenCalledWith(projectId);
    expect(findMany).toHaveBeenCalledWith({
      where: { projectId },
      select: { id: true, config: true },
    });
    expect(releaseConnections).toHaveBeenCalledWith(connections, projectId);
  });
  it('keeps runtime data when the project-delete transaction fails to commit', async () => {
    const drop = jest.fn();
    const prisma = {
      datasource: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn().mockRejectedValue(new Error('commit failed')),
    };
    const service = new ProjectsService(
      prisma as unknown as PrismaService,
      {} as ProjectImagesService,
      undefined,
      undefined,
      { drop } as unknown as RuntimeStoreService,
    );
    await expect(service.remove(projectId)).rejects.toThrow('commit failed');
    expect(drop).not.toHaveBeenCalled();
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

describe('ProjectsService screen theme', () => {
  it('saves the project screen theme and clears a blank background', async () => {
    const update = jest.fn().mockResolvedValue({});
    const prisma = {
      project: { update },
      $transaction: (fn: (tx: unknown) => Promise<unknown>) => fn(prisma),
    };
    const service = new ProjectsService(
      prisma as unknown as PrismaService,
      {} as ProjectImagesService,
    );
    jest.spyOn(service, 'findOne').mockResolvedValue({} as never);
    const user = { id: 'u', role: 'ADMIN' } as never;

    await service.update(
      projectId,
      { screenTheme: 'dark', screenBackground: ' #111827 ' },
      user,
    );
    await service.update(projectId, { screenBackground: '  ' }, user);

    expect(update.mock.calls[0][0].data).toMatchObject({
      screenTheme: 'dark',
      screenBackground: '#111827',
    });
    expect(update.mock.calls[1][0].data).toMatchObject({
      screenTheme: undefined,
      screenBackground: null,
    });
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
      { id: dsA, name: 'Zeta PLC', type: 'MODBUS_TCP' },
      { id: dsB, name: 'Alpha PLC', type: 'MQTT' },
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
        { datasourceId: dsB, name: 'Alpha PLC', type: 'MQTT', count: 2 },
        { datasourceId: dsA, name: 'Zeta PLC', type: 'MODBUS_TCP', count: 3 },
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

describe('ProjectsService create', () => {
  it('seeds vi (default), en, zh-TW and zh-CN languages with starter glossary', async () => {
    const createProject = jest.fn().mockResolvedValue({
      id: projectId,
      screenWidth: 1920,
      screenHeight: 1080,
    });
    const createLanguages = jest.fn().mockResolvedValue({ count: 4 });
    const createGlossary = jest.fn().mockResolvedValue({ count: 0 });
    const createMember = jest.fn().mockResolvedValue({});
    const createScreen = jest.fn().mockResolvedValue({});
    const prisma = {
      project: { create: createProject },
      projectLanguage: { createMany: createLanguages },
      projectGlossaryTerm: { createMany: createGlossary },
      projectMember: { create: createMember },
      screen: { create: createScreen },
      $transaction: (fn: (tx: unknown) => Promise<unknown>) => fn(prisma),
    };
    const service = new ProjectsService(
      prisma as unknown as PrismaService,
      {} as ProjectImagesService,
    );
    jest.spyOn(service, 'findOne').mockResolvedValue({ id: projectId } as never);

    await service.create(
      { name: 'Factory Line' },
      { id: 'u1', role: 'ADMIN' } as never,
    );

    expect(createLanguages).toHaveBeenCalledWith({
      data: [
        {
          projectId,
          locale: 'vi',
          displayName: 'Tiếng Việt',
          isDefault: true,
        },
        {
          projectId,
          locale: 'en',
          displayName: 'English',
          isDefault: false,
        },
        {
          projectId,
          locale: 'zh-TW',
          displayName: '繁體中文',
          isDefault: false,
        },
        {
          projectId,
          locale: 'zh-CN',
          displayName: '简体中文',
          isDefault: false,
        },
      ],
    });
    expect(createGlossary).toHaveBeenCalledTimes(1);
    const glossaryRows = createGlossary.mock.calls[0][0].data as Array<{
      texts: Record<string, string>;
    }>;
    expect(glossaryRows.length).toBeGreaterThan(0);
    expect(Object.keys(glossaryRows[0].texts).sort()).toEqual([
      'en',
      'vi',
      'zh-CN',
      'zh-TW',
    ]);
  });
});
