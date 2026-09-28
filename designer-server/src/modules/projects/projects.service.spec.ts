import { PrismaService } from '../../database/prisma.service';
import { ProjectImagesService } from './project-images.service';
import { ProjectsService } from './projects.service';

const projectId = '10000000-0000-4000-8000-000000000001';

describe('ProjectsService connections', () => {
  it('lists every global connection with only this project tag count, redacted', async () => {
    const findMany = jest.fn().mockResolvedValue([
      {
        id: 'd',
        config: { endpoint: 'opc.tcp://plc', password: 'secret' },
        _count: { tags: 2 },
      },
    ]);
    const service = new ProjectsService(
      { datasource: { findMany } } as unknown as PrismaService,
      {} as ProjectImagesService,
    );

    await expect(service.datasources(projectId)).resolves.toEqual([
      { id: 'd', config: { endpoint: 'opc.tcp://plc' }, _count: { tags: 2 } },
    ]);
    expect(findMany.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        include: {
          _count: { select: { tags: { where: { projectId } } } },
        },
      }),
    );
    expect(findMany.mock.calls[0][0].where).toBeUndefined();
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
