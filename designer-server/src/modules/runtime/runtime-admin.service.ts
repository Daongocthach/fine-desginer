import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../database/prisma.service';
import {
  CreateRuntimeRoleDto,
  CreateRuntimeUserDto,
  UpdateRuntimeRoleDto,
  UpdateRuntimeSettingsDto,
  UpdateRuntimeUserDto,
} from './dto/runtime-admin.dto';
import {
  RuntimeAuthService,
  runtimeUserSelect,
  serializeRuntimeUser,
} from './runtime-auth.service';
import { DEFAULT_RUNTIME_ROLES } from './runtime.constants';

const roleSelect = {
  id: true,
  projectId: true,
  code: true,
  name: true,
  description: true,
  canWrite: true,
  sortOrder: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { users: true } },
} satisfies Prisma.ProjectRuntimeRoleSelect;

type RoleRecord = Prisma.ProjectRuntimeRoleGetPayload<{
  select: typeof roleSelect;
}>;

/** Runtime access settings, roles and accounts of a project (designer side). */
@Injectable()
export class RuntimeAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: RuntimeAuthService,
  ) {}

  async settings(projectId: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: {
        runtimeAuthMode: true,
        runtimeAllowRegister: true,
        runtimeDefaultRoleId: true,
      },
    });
    if (!project) throw new NotFoundException('Project not found');
    return {
      mode: project.runtimeAuthMode,
      allowRegister: project.runtimeAllowRegister,
      defaultRoleId: project.runtimeDefaultRoleId,
    };
  }

  async updateSettings(projectId: string, dto: UpdateRuntimeSettingsDto) {
    if (dto.defaultRoleId) await this.findRole(projectId, dto.defaultRoleId);
    await this.prisma.project.update({
      where: { id: projectId },
      data: {
        runtimeAuthMode: dto.mode,
        runtimeAllowRegister: dto.allowRegister,
        runtimeDefaultRoleId: dto.defaultRoleId,
      },
    });
    return this.settings(projectId);
  }

  async roles(projectId: string) {
    await this.ensureDefaultRoles(projectId);
    const roles = await this.prisma.projectRuntimeRole.findMany({
      where: { projectId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: roleSelect,
    });
    return roles.map(serializeRole);
  }

  async createRole(projectId: string, dto: CreateRuntimeRoleDto) {
    const last = await this.prisma.projectRuntimeRole.findFirst({
      where: { projectId },
      orderBy: { sortOrder: 'desc' },
      select: { sortOrder: true },
    });
    try {
      const role = await this.prisma.projectRuntimeRole.create({
        data: {
          projectId,
          code: dto.code.trim().toUpperCase(),
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
          canWrite: dto.canWrite ?? false,
          sortOrder: dto.sortOrder ?? (last?.sortOrder ?? 0) + 10,
        },
        select: roleSelect,
      });
      return serializeRole(role);
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException('A role with this code already exists');
      throw error;
    }
  }

  async updateRole(
    projectId: string,
    roleId: string,
    dto: UpdateRuntimeRoleDto,
  ) {
    await this.findRole(projectId, roleId);
    const role = await this.prisma.projectRuntimeRole.update({
      where: { id: roleId },
      data: {
        name: dto.name?.trim(),
        description: dto.description === null ? null : dto.description?.trim(),
        canWrite: dto.canWrite,
        sortOrder: dto.sortOrder,
      },
      select: roleSelect,
    });
    return serializeRole(role);
  }

  /** Widgets that still list the role keep the stale id, which matches nobody. */
  async deleteRole(projectId: string, roleId: string) {
    const role = await this.findRole(projectId, roleId);
    if (role._count.users)
      throw new ConflictException(
        'Move the accounts of this role to another role first',
      );
    const count = await this.prisma.projectRuntimeRole.count({
      where: { projectId },
    });
    if (count <= 1)
      throw new ConflictException('A project needs at least one runtime role');
    await this.prisma.projectRuntimeRole.delete({ where: { id: roleId } });
  }

  async users(projectId: string) {
    const users = await this.prisma.projectRuntimeUser.findMany({
      where: { projectId },
      orderBy: [{ status: 'desc' }, { username: 'asc' }],
      select: runtimeUserSelect,
    });
    return users.map(serializeRuntimeUser);
  }

  async createUser(projectId: string, dto: CreateRuntimeUserDto) {
    await this.findRole(projectId, dto.roleId);
    try {
      const user = await this.prisma.projectRuntimeUser.create({
        data: {
          projectId,
          username: dto.username.trim().toLowerCase(),
          displayName: dto.displayName?.trim() || null,
          passwordHash: await bcrypt.hash(dto.password, 12),
          roleId: dto.roleId,
          status: dto.status ?? 'ACTIVE',
        },
        select: runtimeUserSelect,
      });
      return serializeRuntimeUser(user);
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException('Username is already used in this project');
      throw error;
    }
  }

  /** Disabling, un-approving or a new password signs the account out everywhere. */
  async updateUser(
    projectId: string,
    userId: string,
    dto: UpdateRuntimeUserDto,
  ) {
    const existing = await this.prisma.projectRuntimeUser.findFirst({
      where: { id: userId, projectId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Runtime user not found');
    if (dto.roleId) await this.findRole(projectId, dto.roleId);
    const passwordHash = dto.password
      ? await bcrypt.hash(dto.password, 12)
      : undefined;
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.projectRuntimeUser.update({
        where: { id: userId },
        data: {
          displayName:
            dto.displayName === null ? null : dto.displayName?.trim(),
          roleId: dto.roleId,
          status: dto.status,
          passwordHash,
        },
        select: runtimeUserSelect,
      });
      if (passwordHash || (dto.status && dto.status !== 'ACTIVE'))
        await this.auth.revokeUserSessions(userId, tx);
      return serializeRuntimeUser(user);
    });
  }

  async deleteUser(projectId: string, userId: string) {
    const deleted = await this.prisma.projectRuntimeUser.deleteMany({
      where: { id: userId, projectId },
    });
    if (!deleted.count) throw new NotFoundException('Runtime user not found');
  }

  /** Projects created before roles existed (or by import) get the default roles. */
  private async ensureDefaultRoles(projectId: string) {
    const count = await this.prisma.projectRuntimeRole.count({
      where: { projectId },
    });
    if (count) return;
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    });
    if (!project) throw new NotFoundException('Project not found');
    await this.prisma.projectRuntimeRole.createMany({
      data: DEFAULT_RUNTIME_ROLES.map((role) => ({ projectId, ...role })),
      skipDuplicates: true,
    });
  }

  private async findRole(
    projectId: string,
    roleId: string,
  ): Promise<RoleRecord> {
    const role = await this.prisma.projectRuntimeRole.findFirst({
      where: { id: roleId, projectId },
      select: roleSelect,
    });
    if (!role)
      throw new BadRequestException('Role does not belong to this project');
    return role;
  }
}

function serializeRole({ _count, ...role }: RoleRecord) {
  return { ...role, userCount: _count.users };
}

function isUniqueViolation(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}
