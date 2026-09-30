import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../database/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { AuthUser } from '../../common/interfaces/auth-user.interface';

const select = {
  id: true,
  username: true,
  displayName: true,
  role: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.user.findMany({
      select,
      orderBy: { createdAt: 'desc' },
    });
  }
  findOne(id: string) {
    return this.prisma.user.findUniqueOrThrow({ where: { id }, select });
  }
  async create(dto: CreateUserDto, actor: AuthUser) {
    const username = dto.username.trim().toLowerCase();
    await this.ensureRoleAssignable(dto.role, actor);
    if (await this.prisma.user.findUnique({ where: { username } })) {
      throw new ConflictException('Username is already registered');
    }
    return this.prisma.user.create({
      data: {
        username,
        displayName: dto.displayName.trim(),
        role: dto.role,
        status: dto.status,
        passwordHash: await bcrypt.hash(dto.password, 12),
      },
      select,
    });
  }
  async update(id: string, dto: UpdateUserDto, actor: AuthUser) {
    const current = await this.prisma.user.findUniqueOrThrow({ where: { id } });
    if (actor.role !== Role.ADMIN && current.role === Role.ADMIN) {
      throw new ForbiddenException(
        'Only administrators can modify an administrator',
      );
    }
    await this.ensureTargetManageable(current.role, actor);
    if (dto.role) await this.ensureRoleAssignable(dto.role, actor);
    const username = dto.username?.trim().toLowerCase();
    if (username) {
      const existing = await this.prisma.user.findFirst({
        where: { username, id: { not: id } },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictException('Username is already registered');
      }
    }
    if (
      current.role === Role.ADMIN &&
      ((dto.role && dto.role !== Role.ADMIN) || dto.status === 'INACTIVE')
    ) {
      await this.ensureAnotherActiveAdmin(id);
    }
    const data: Prisma.UserUpdateInput = {
      username,
      displayName: dto.displayName?.trim(),
      accessRole: dto.role ? { connect: { code: dto.role } } : undefined,
      status: dto.status,
    };
    if (!dto.password) {
      return this.prisma.user.update({ where: { id }, data, select });
    }

    data.passwordHash = await bcrypt.hash(dto.password, 12);
    const now = new Date();
    const [updated] = await this.prisma.$transaction([
      this.prisma.user.update({ where: { id }, data, select }),
      this.prisma.authSession.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: now },
      }),
      this.prisma.refreshToken.updateMany({
        where: { session: { userId: id }, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);
    return updated;
  }
  async remove(id: string, user: AuthUser) {
    if (id === user.id) {
      throw new ForbiddenException('You cannot delete your own account');
    }
    const current = await this.prisma.user.findUniqueOrThrow({ where: { id } });
    await this.ensureTargetManageable(current.role, user);
    if (current.role === Role.ADMIN && current.status === 'ACTIVE') {
      await this.ensureAnotherActiveAdmin(id);
    }
    return this.prisma.user.delete({ where: { id }, select });
  }

  /** Non-admins may only manage accounts whose role does not exceed their own. */
  private async ensureTargetManageable(targetRole: string, actor: AuthUser) {
    if (actor.role === Role.ADMIN) return;
    if (targetRole === Role.ADMIN) {
      throw new ForbiddenException(
        'Only administrators can modify an administrator',
      );
    }
    await this.ensureRoleAssignable(targetRole, actor);
  }

  private async ensureRoleAssignable(code: string, actor: AuthUser) {
    const role = await this.prisma.accessRole.findUnique({
      where: { code },
      select: {
        rolePermissions: {
          select: { permission: { select: { code: true } } },
        },
      },
    });
    if (!role) throw new NotFoundException('Role not found');
    if (actor.role === Role.ADMIN) return;

    const actorPermissions = new Set(actor.permissions ?? []);
    const exceedsActor = role.rolePermissions.some(
      (item) => !actorPermissions.has(item.permission.code),
    );
    if (exceedsActor) {
      throw new ForbiddenException(
        'You cannot assign a role with permissions you do not have',
      );
    }
  }

  private async ensureAnotherActiveAdmin(excludedId: string) {
    const count = await this.prisma.user.count({
      where: { id: { not: excludedId }, role: Role.ADMIN, status: 'ACTIVE' },
    });
    if (count === 0) {
      throw new ConflictException(
        'At least one active administrator is required',
      );
    }
  }
}
