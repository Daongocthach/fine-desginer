import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { ProjectArchiveService } from './project-archive.service';

describe('ProjectArchiveService', () => {
  const user: AuthUser = {
    id: 'u-1',
    username: 'admin',
    role: 'ADMIN',
    sessionId: 's-1',
  };
  let prisma: {
    project: { findUniqueOrThrow: jest.Mock; update: jest.Mock };
  };
  let audit: { log: jest.Mock };
  let service: ProjectArchiveService;

  beforeEach(() => {
    prisma = {
      project: { findUniqueOrThrow: jest.fn(), update: jest.fn() },
    };
    audit = { log: jest.fn() };
    service = new ProjectArchiveService(
      prisma as unknown as PrismaService,
      audit as never,
    );
  });

  it('archives a stopped project and logs it', async () => {
    prisma.project.findUniqueOrThrow.mockResolvedValue({ archivedAt: null });
    await service.archive('p-1', user);
    expect(prisma.project.update).toHaveBeenCalledWith({
      where: { id: 'p-1' },
      data: { archivedAt: expect.any(Date) },
    });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'project.archive', projectId: 'p-1' }),
    );
  });

  it('archives a running project too (archive is only a list filter)', async () => {
    prisma.project.findUniqueOrThrow.mockResolvedValue({ archivedAt: null });
    await service.archive('p-1', user);
    expect(prisma.project.update).toHaveBeenCalled();
  });

  it('leaves an already archived project unchanged', async () => {
    prisma.project.findUniqueOrThrow.mockResolvedValue({
      archivedAt: new Date(),
    });
    await service.archive('p-1', user);
    expect(prisma.project.update).not.toHaveBeenCalled();
  });

  it('restores an archived project', async () => {
    prisma.project.findUniqueOrThrow.mockResolvedValue({
      archivedAt: new Date(),
    });
    await service.restore('p-1', user);
    expect(prisma.project.update).toHaveBeenCalledWith({
      where: { id: 'p-1' },
      data: { archivedAt: null },
    });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'project.restore' }),
    );
  });
});
