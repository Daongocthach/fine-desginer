import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../enums/role.enum';
import { ProjectPermission } from '../enums/project-permission.enum';
import { ProjectResource } from '../decorators/project-access.decorator';
import { PrismaService } from '../../database/prisma.service';
import { ProjectAccessGuard } from './project-access.guard';

const attackerProjectId = '10000000-0000-4000-8000-00000000000a';
const victimProjectId = '10000000-0000-4000-8000-00000000000b';
const screenId = '20000000-0000-4000-8000-000000000001';
const tagId = '40000000-0000-4000-8000-000000000001';

function createGuard(
  prisma: Record<string, unknown>,
  permission: ProjectPermission,
  resource: ProjectResource,
) {
  const reflector = {
    getAllAndOverride: jest.fn().mockReturnValue({ permission, resource }),
  } as unknown as Reflector;
  return new ProjectAccessGuard(reflector, prisma as unknown as PrismaService);
}

function context(request: {
  role?: Role;
  params?: Record<string, string>;
  body?: Record<string, unknown>;
}) {
  return {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({
      getRequest: () => ({
        user: {
          id: 'user-id',
          username: 'engineer',
          role: request.role ?? Role.ENGINEER,
          sessionId: 'session-id',
        },
        params: request.params ?? {},
        body: request.body ?? {},
      }),
    }),
  } as unknown as ExecutionContext;
}

/** Membership: ADMIN on the attacker's project only. */
function memberships(permissionByProject: Record<string, string>) {
  return {
    findUnique: jest.fn(
      ({ where }: { where: { projectId_userId: { projectId: string } } }) => {
        const permission =
          permissionByProject[where.projectId_userId.projectId];
        return Promise.resolve(permission ? { permission } : null);
      },
    ),
  };
}

describe('ProjectAccessGuard', () => {
  it('resolves widget creation access from body.screenId', async () => {
    const widgetFindUnique = jest.fn();
    const guard = createGuard(
      {
        widget: { findUnique: widgetFindUnique },
        screen: {
          findUnique: jest.fn().mockResolvedValue({ projectId: 'project-id' }),
        },
        projectMember: {
          findUnique: jest.fn().mockResolvedValue({ permission: 'EDIT' }),
        },
      },
      ProjectPermission.EDIT,
      'widget',
    );

    await expect(
      guard.canActivate(
        context({ body: { screenId: '10000000-0000-4000-8000-000000000001' } }),
      ),
    ).resolves.toBe(true);
    expect(widgetFindUnique).not.toHaveBeenCalled();
  });

  it('ignores body.projectId when authorizing a project route', async () => {
    const guard = createGuard(
      { projectMember: memberships({ [attackerProjectId]: 'ADMIN' }) },
      ProjectPermission.ADMIN,
      'project',
    );

    await expect(
      guard.canActivate(
        context({
          params: { id: victimProjectId },
          body: { projectId: attackerProjectId },
        }),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('derives the screen project from the database, not the body', async () => {
    const guard = createGuard(
      {
        screen: {
          findUnique: jest
            .fn()
            .mockResolvedValue({ projectId: victimProjectId }),
        },
        projectMember: memberships({ [attackerProjectId]: 'ADMIN' }),
      },
      ProjectPermission.EDIT,
      'screen',
    );

    await expect(
      guard.canActivate(
        context({
          params: { id: screenId },
          body: { projectId: attackerProjectId },
        }),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('derives a tag project from the tag row, not the body', async () => {
    const guard = createGuard(
      {
        tag: {
          findUnique: jest
            .fn()
            .mockResolvedValue({ projectId: victimProjectId }),
        },
        projectMember: memberships({ [attackerProjectId]: 'ADMIN' }),
      },
      ProjectPermission.EDIT,
      'tag',
    );

    await expect(
      guard.canActivate(
        context({
          params: { id: tagId },
          body: { projectId: attackerProjectId },
        }),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('still uses body.projectId for create routes without a route id', async () => {
    const guard = createGuard(
      { projectMember: memberships({ [attackerProjectId]: 'EDIT' }) },
      ProjectPermission.EDIT,
      'screen',
    );

    await expect(
      guard.canActivate(context({ body: { projectId: attackerProjectId } })),
    ).resolves.toBe(true);
  });

  it('requires project membership for OPERATOR accounts', async () => {
    const guard = createGuard(
      { projectMember: memberships({}) },
      ProjectPermission.VIEW,
      'project',
    );

    await expect(
      guard.canActivate(
        context({ role: Role.OPERATOR, params: { id: victimProjectId } }),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('caps OPERATOR members at VIEW permission', async () => {
    const guard = createGuard(
      { projectMember: memberships({ [victimProjectId]: 'ADMIN' }) },
      ProjectPermission.EDIT,
      'project',
    );

    await expect(
      guard.canActivate(
        context({ role: Role.OPERATOR, params: { id: victimProjectId } }),
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
