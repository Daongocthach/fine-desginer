import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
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

    return {
      roles: roles.map(({ _count, rolePermissions, ...role }) => ({
        ...role,
        userCount: _count.users,
        permissionIds: rolePermissions.map((item) => item.permissionId),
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
      return await this.prisma.permission.create({
        data: {
          code: dto.code.trim(),
          name: dto.name.trim(),
          group: dto.group?.trim() || 'General',
          description: dto.description?.trim() || null,
        },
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
  ) {
    const [role, permission] = await Promise.all([
      this.prisma.accessRole.findUnique({ where: { id: roleId } }),
      this.prisma.permission.findUnique({ where: { id: permissionId } }),
    ]);
    if (!role) throw new NotFoundException('Role not found');
    if (!permission) throw new NotFoundException('Permission not found');
    if (
      !enabled &&
      role.code === 'ADMIN' &&
      permission.code === 'roles.manage'
    ) {
      throw new ConflictException(
        'roles.manage cannot be removed from the administrator role',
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
