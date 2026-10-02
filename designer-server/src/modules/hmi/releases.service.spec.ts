import { ReleasesService } from './releases.service';
import type { PrismaService } from '../../database/prisma.service';
import type { DocumentsService } from './documents.service';
import type { ComponentLibraryService } from './component-library.service';

const projectId = '10000000-0000-4000-8000-000000000001';
const screenId = '20000000-0000-4000-8000-000000000001';
const popupId = '20000000-0000-4000-8000-000000000002';

function service(snapshot: unknown) {
  const prisma = {
    project: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ activePublicationId: 'release' }),
    },
    projectPublication: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ id: 'release', projectId, snapshot }),
    },
    screen: {
      findMany: jest.fn().mockResolvedValue([
        { id: screenId, type: 'PAGE' },
        { id: popupId, type: 'POPUP' },
      ]),
    },
  };
  const releases = new ReleasesService(
    prisma as unknown as PrismaService,
    {} as DocumentsService,
    {} as ComponentLibraryService,
  );
  return { releases, prisma };
}

describe('ReleasesService.active', () => {
  it('fills screen ownership and type missing from early format-2 releases', async () => {
    const { releases } = service({
      format: 2,
      screens: [{ id: screenId }, { id: popupId }],
    });
    const publication = await releases.active(projectId);
    expect((publication.snapshot as { screens: unknown[] }).screens).toEqual([
      { id: screenId, projectId, type: 'PAGE' },
      { id: popupId, projectId, type: 'POPUP' },
    ]);
  });

  it('serves complete snapshots unchanged', async () => {
    const snapshot = {
      format: 2,
      screens: [{ id: screenId, projectId, type: 'PAGE' }],
    };
    const { releases, prisma } = service(snapshot);
    const publication = await releases.active(projectId);
    expect(publication.snapshot).toBe(snapshot);
    expect(prisma.screen.findMany).not.toHaveBeenCalled();
  });
});
