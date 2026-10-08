import { ForbiddenException } from '@nestjs/common';
import { Role } from '../../common/enums/role.enum';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { ProjectMembersService } from './project-members.service';

const projectId = '10000000-0000-4000-8000-00000000000a';
const userId = '30000000-0000-4000-8000-000000000001';

function actor(role: Role = Role.ENGINEER): AuthUser {
  return { id: 'actor-id', username: 'actor', role, sessionId: 's' };
}

function setup(
  membership: { permission: string; canManageMembers: boolean } | null,
) {
  const prisma = {
    project: {
      findUniqueOrThrow: jest.fn().mockResolvedValue({
        ownerId: 'owner-id',
        members: membership ? [membership] : [],
      }),
    },
    user: {
      findFirst: jest.fn().mockResolvedValue({ id: userId }),
      findMany: jest.fn().mockResolvedValue([]),
    },
    projectMember: {
      create: jest.fn().mockResolvedValue({ id: 'member-id' }),
    },
  };
  const service = new ProjectMembersService(
    prisma as unknown as PrismaService,
  );
  return { prisma, service };
}

describe('ProjectMembersService', () => {
  it('lets a project ADMIN grant member management', async () => {
    const { prisma, service } = setup({
      permission: 'ADMIN',
      canManageMembers: false,
    });
    await service.create(
      projectId,
      { userId, permission: ProjectPermission.EDIT, canManageMembers: true },
      actor(),
    );
    expect(prisma.projectMember.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ canManageMembers: true }) as unknown,
      }),
    );
  });

  it('lets a member manager add members up to their own permission', async () => {
    const { prisma, service } = setup({
      permission: 'EDIT',
      canManageMembers: true,
    });
    await service.create(
      projectId,
      { userId, permission: ProjectPermission.EDIT },
      actor(),
    );
    expect(prisma.projectMember.create).toHaveBeenCalled();
  });

  it('stops a member manager from granting a higher permission', async () => {
    const { prisma, service } = setup({
      permission: 'EDIT',
      canManageMembers: true,
    });
    await expect(
      service.create(
        projectId,
        { userId, permission: ProjectPermission.ADMIN },
        actor(),
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.projectMember.create).not.toHaveBeenCalled();
  });

  it('stops a member manager from passing the right on', async () => {
    const { service } = setup({ permission: 'EDIT', canManageMembers: true });
    await expect(
      service.create(
        projectId,
        { userId, permission: ProjectPermission.VIEW, canManageMembers: true },
        actor(),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects members without the right', async () => {
    const { service } = setup({ permission: 'EDIT', canManageMembers: false });
    await expect(
      service.create(
        projectId,
        { userId, permission: ProjectPermission.VIEW },
        actor(),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('lists every active non-member when no search is given', async () => {
    const { prisma, service } = setup(null);
    await service.findCandidates(projectId);
    const where = (
      prisma.user.findMany.mock.calls[0] as [{ where: Record<string, unknown> }]
    )[0].where;
    expect(where).not.toHaveProperty('OR');
    expect(where).toMatchObject({ status: 'ACTIVE' });
  });
});
