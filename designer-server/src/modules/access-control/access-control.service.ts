import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { CreatePermissionDto } from './dto/create-permission.dto';
import { CreateRoleDto } from './dto/create-role.dto';

const roleSelect = {
  id: true,
  code: true,
  name: true,
  description: true,
  isSystem: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { users: true } },
  rolePermissions: { select: { permissionId: true } },
} satisfies Prisma.AccessRoleSelect;

@Injectable()
export class AccessControlService {
  constructor(private readonly prisma: PrismaService) {}

  async getMatrix() {
    const [roles, permissions] = await Promise.all([
      this.prisma.accessRole.findMany({
        select: roleSelect,
        orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
      }),
      this.prisma.permission.findMany({
        orderBy: [{ group: 'asc' }, { name: 'asc' }],
      }),
    ]);
    const allPermissionIds = permissions.map((permission) => permission.id);

    return {
      roles: roles.map(({ _count, rolePermissions, ...role }) => ({
        ...role,
        userCount: _count.users,
        permissionIds:
          role.code === 'ADMIN'
            ? allPermissionIds
            : rolePermissions.map((item) => item.permissionId),
      })),
      permissions,
    };
  }

  async listRoles() {
    const roles = await this.prisma.accessRole.findMany({
      select: roleSelect,
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    });
    return roles.map(({ _count, rolePermissions, ...role }) => ({
      ...role,
      userCount: _count.users,
      permissionIds: rolePermissions.map((item) => item.permissionId),
    }));
  }

  async createRole(dto: CreateRoleDto) {
    try {
      const created = await this.prisma.accessRole.create({
        data: {
          code: dto.code.trim(),
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
        },
        select: roleSelect,
      });
      const { _count, rolePermissions, ...role } = created;
      return {
        ...role,
        userCount: _count.users,
        permissionIds: rolePermissions.map((item) => item.permissionId),
      };
    } catch (error) {
      this.throwConflictOnDuplicate(error, 'Role code already exists');
      throw error;
    }
  }

  async createPermission(dto: CreatePermissionDto) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const permission = await tx.permission.create({
          data: {
            code: dto.code.trim(),
            name: dto.name.trim(),
            group: dto.group?.trim() || 'General',
            description: dto.description?.trim() || null,
          },
        });
        const administrator = await tx.accessRole.findUnique({
          where: { code: 'ADMIN' },
          select: { id: true },
        });
        if (!administrator) {
          throw new NotFoundException('Administrator role not found');
        }
        await tx.rolePermission.create({
          data: {
            roleId: administrator.id,
            permissionId: permission.id,
          },
        });
        return permission;
      });
    } catch (error) {
      this.throwConflictOnDuplicate(error, 'Permission code already exists');
      throw error;
    }
  }

  async setRolePermission(
    roleId: string,
    permissionId: string,
    enabled: boolean,
    actor: AuthUser,
  ) {
    const [role, permission] = await Promise.all([
      this.prisma.accessRole.findUnique({ where: { id: roleId } }),
      this.prisma.permission.findUnique({ where: { id: permissionId } }),
    ]);
    if (!role) throw new NotFoundException('Role not found');
    if (!permission) throw new NotFoundException('Permission not found');
    // Non-admins must not escalate: no editing their own role or the
    // administrator role, and no granting permissions they do not hold.
    if (actor.role !== Role.ADMIN) {
      if (role.code === actor.role || role.code === Role.ADMIN) {
        throw new ForbiddenException(
          'You cannot change permissions of this role',
        );
      }
      if (enabled && !(actor.permissions ?? []).includes(permission.code)) {
        throw new ForbiddenException(
          'You cannot grant a permission you do not have',
        );
      }
    }
    if (!enabled && role.code === 'ADMIN') {
      throw new ConflictException(
        'Permissions cannot be removed from the administrator role',
      );
    }

    if (enabled) {
      await this.prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId, permissionId } },
        update: {},
        create: { roleId, permissionId },
      });
    } else {
      await this.prisma.rolePermission.deleteMany({
        where: { roleId, permissionId },
      });
    }
    return { roleId, permissionId, enabled };
  }

  private throwConflictOnDuplicate(error: unknown, message: string) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(message);
    }
  }
}
