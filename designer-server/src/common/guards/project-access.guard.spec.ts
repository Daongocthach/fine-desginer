import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../enums/role.enum';
import { ProjectPermission } from '../enums/project-permission.enum';
import { PrismaService } from '../../database/prisma.service';
import { ProjectAccessGuard } from './project-access.guard';

describe('ProjectAccessGuard', () => {
  it('resolves widget creation access from body.screenId', async () => {
    const widgetFindUnique = jest.fn();
    const prisma = {
      widget: { findUnique: widgetFindUnique },
      screen: {
        findUnique: jest.fn().mockResolvedValue({ projectId: 'project-id' }),
      },
      projectMember: {
        findUnique: jest.fn().mockResolvedValue({ permission: 'EDIT' }),
      },
    } as unknown as PrismaService;
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue({
        permission: ProjectPermission.EDIT,
        resource: 'widget',
      }),
    } as unknown as Reflector;
    const guard = new ProjectAccessGuard(reflector, prisma);
    const context = {
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({
        getRequest: () => ({
          user: {
            id: 'user-id',
            email: 'engineer@example.com',
            role: Role.ENGINEER,
            sessionId: 'session-id',
          },
          params: {},
          body: { screenId: '10000000-0000-4000-8000-000000000001' },
        }),
      }),
    } as unknown as ExecutionContext;

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(widgetFindUnique).not.toHaveBeenCalled();
  });
});
