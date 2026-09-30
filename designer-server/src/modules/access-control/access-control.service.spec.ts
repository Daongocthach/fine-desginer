import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AccessControlService } from './access-control.service';

const roleId = '40000000-0000-4000-8000-000000000001';
const permissionId = '50000000-0000-4000-8000-000000000001';

function service(roleCode: string, upsert = jest.fn()) {
  return new AccessControlService({
    accessRole: {
      findUnique: jest.fn().mockResolvedValue({ id: roleId, code: roleCode }),
    },
    permission: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ id: permissionId, code: 'users.manage' }),
    },
    rolePermission: { upsert, deleteMany: jest.fn() },
  } as unknown as PrismaService);
}

const manager = {
  id: 'manager-id',
  username: 'manager',
  role: 'MANAGER',
  permissions: ['roles.manage'],
  sessionId: 's',
};

describe('AccessControlService.setRolePermission', () => {
  it('prevents a non-admin from changing their own role', async () => {
    await expect(
      service('MANAGER').setRolePermission(roleId, permissionId, true, manager),
    ).rejects.toThrow(ForbiddenException);
  });

  it('prevents granting a permission the actor does not hold', async () => {
    await expect(
      service('VIEWER').setRolePermission(roleId, permissionId, true, manager),
    ).rejects.toThrow('You cannot grant a permission you do not have');
  });

  it('lets administrators grant any permission', async () => {
    const upsert = jest.fn();
    await service('VIEWER', upsert).setRolePermission(
      roleId,
      permissionId,
      true,
      { ...manager, role: 'ADMIN' },
    );
    expect(upsert).toHaveBeenCalled();
  });
});
