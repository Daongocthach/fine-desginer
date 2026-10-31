import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../database/prisma.service';
import { RuntimeAccountsStore } from '../runtime-store/runtime-accounts.store';
import { RuntimeLoginDto } from './dto/runtime-auth.dto';
import {
  CreateRuntimeRoleDto,
  CreateRuntimeUserDto,
  UpdateRuntimeRoleDto,
  UpdateRuntimeSettingsDto,
  UpdateRuntimeUserDto,
} from './dto/runtime-admin.dto';
import {
  normalizeEmployeeCode,
  serializeRuntimeAccount,
} from './runtime-auth.service';
import {
  buildRuntimeAccessPolicy,
  type RuntimePolicyRole,
} from './runtime-policy';
import {
  DEFAULT_RUNTIME_ROLES,
  RUNTIME_LOGIN_FAILURE_WINDOW_MS,
  RUNTIME_LOGIN_MAX_FAILURES,
} from './runtime.constants';

const roleSelect = {
  id: true,
  projectId: true,
  code: true,
  name: true,
  description: true,
  permissions: true,
  startupScreenId: true,
  isSystem: true,
  sortOrder: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ProjectRuntimeRoleSelect;

type RoleRecord = Prisma.ProjectRuntimeRoleGetPayload<{
  select: typeof roleSelect;
}>;

/** Number of sign-in events listed per account. */
const EVENT_LIMIT = 50;

/**
 * Runtime access of a project, managed from the designer: settings and roles
 * (design data, applied when published) and the runtime accounts (runtime
 * data in the project schema, applied at once).
 */
@Injectable()
export class RuntimeAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: RuntimeAccountsStore,
  ) {}

  async settings(projectId: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: {
        runtimeLoginScreenId: true,
        runtimeAllowRegister: true,
        runtimeRequireApproval: true,
        runtimeDefaultRoleId: true,
        runtimeAccessTokenTtlMinutes: true,
        runtimeRefreshTokenTtlDays: true,
      },
    });
    if (!project) throw new NotFoundException('Project not found');
    return {
      loginScreenId: project.runtimeLoginScreenId,
      allowRegister: project.runtimeAllowRegister,
      requireApproval: project.runtimeRequireApproval,
      defaultRoleId: project.runtimeDefaultRoleId,
      accessTokenTtlMinutes: project.runtimeAccessTokenTtlMinutes,
      refreshTokenTtlDays: project.runtimeRefreshTokenTtlDays,
    };
  }

  async updateSettings(projectId: string, dto: UpdateRuntimeSettingsDto) {
    if (dto.defaultRoleId) await this.findRole(projectId, dto.defaultRoleId);
    if (dto.loginScreenId) await this.findScreen(projectId, dto.loginScreenId);
    await this.prisma.project.update({
      where: { id: projectId },
      data: {
        runtimeLoginScreenId: dto.loginScreenId,
        runtimeAllowRegister: dto.allowRegister,
        runtimeRequireApproval: dto.requireApproval,
        runtimeDefaultRoleId: dto.defaultRoleId,
        runtimeAccessTokenTtlMinutes: dto.accessTokenTtlMinutes,
        runtimeRefreshTokenTtlDays: dto.refreshTokenTtlDays,
      },
    });
    return this.settings(projectId);
  }

  async roles(projectId: string) {
    await this.ensureDefaultRoles(projectId);
    const [roles, counts] = await Promise.all([
      this.prisma.projectRuntimeRole.findMany({
        where: { projectId },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        select: roleSelect,
      }),
      this.accounts.countByRole(projectId),
    ]);
    return roles.map((role) => ({
      ...role,
      userCount: counts.get(role.id) ?? 0,
    }));
  }

  async createRole(projectId: string, dto: CreateRuntimeRoleDto) {
    if (dto.startupScreenId)
      await this.findScreen(projectId, dto.startupScreenId);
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
          permissions: dto.permissions ?? [],
          startupScreenId: dto.startupScreenId ?? null,
          sortOrder: dto.sortOrder ?? (last?.sortOrder ?? 0) + 10,
        },
        select: roleSelect,
      });
      return { ...role, userCount: 0 };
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
    if (dto.startupScreenId)
      await this.findScreen(projectId, dto.startupScreenId);
    const role = await this.prisma.projectRuntimeRole.update({
      where: { id: roleId },
      data: {
        name: dto.name?.trim(),
        description: dto.description === null ? null : dto.description?.trim(),
        permissions: dto.permissions,
        startupScreenId: dto.startupScreenId,
        sortOrder: dto.sortOrder,
      },
      select: roleSelect,
    });
    const counts = await this.accounts.countByRole(projectId);
    return { ...role, userCount: counts.get(role.id) ?? 0 };
  }

  /** Widgets and screens that still list the role keep the stale id, which matches nobody. */
  async deleteRole(projectId: string, roleId: string) {
    const role = await this.findRole(projectId, roleId);
    if (role.isSystem)
      throw new ConflictException('Default roles cannot be deleted');
    if ((await this.accounts.countByRole(projectId)).get(roleId))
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
    const [accounts, roles] = await Promise.all([
      this.accounts.listUsers(projectId),
      this.draftRoles(projectId),
    ]);
    return accounts.map((account) =>
      serializeRuntimeAccount(account, { roles }),
    );
  }

  /** Departments and workshops already used, for suggestions. */
  organization(projectId: string) {
    return this.accounts.organization(projectId);
  }

  async createUser(projectId: string, dto: CreateRuntimeUserDto) {
    await this.findRole(projectId, dto.roleId);
    const account = await this.accounts.createUser(projectId, {
      employeeCode: normalizeEmployeeCode(dto.employeeCode),
      passwordHash: await bcrypt.hash(dto.password, 12),
      department: dto.department?.trim() || null,
      workshop: dto.workshop?.trim() || null,
      roleId: dto.roleId,
      status: dto.status ?? 'ACTIVE',
    });
    return serializeRuntimeAccount(account, {
      roles: await this.draftRoles(projectId),
    });
  }

  /** Locking or a new password signs the account out everywhere. */
  async updateUser(
    projectId: string,
    userId: string,
    dto: UpdateRuntimeUserDto,
  ) {
    if (dto.roleId) await this.findRole(projectId, dto.roleId);
    const account = await this.accounts.updateUser(projectId, userId, {
      department:
        dto.department === undefined
          ? undefined
          : dto.department?.trim() || null,
      workshop:
        dto.workshop === undefined ? undefined : dto.workshop?.trim() || null,
      roleId: dto.roleId,
      status: dto.status,
      passwordHash: dto.password
        ? await bcrypt.hash(dto.password, 12)
        : undefined,
      revokeTokens:
        Boolean(dto.password) ||
        (dto.status !== undefined && dto.status !== 'ACTIVE'),
    });
    if (!account) throw new NotFoundException('Runtime user not found');
    return serializeRuntimeAccount(account, {
      roles: await this.draftRoles(projectId),
    });
  }

  async deleteUser(projectId: string, userId: string) {
    if (!(await this.accounts.deleteUser(projectId, userId)))
      throw new NotFoundException('Runtime user not found');
  }

  /** Recent sign-in events of an account (login, failed login, registration). */
  async userEvents(projectId: string, userId: string) {
    if (!(await this.accounts.findById(projectId, userId)))
      throw new NotFoundException('Runtime user not found');
    return this.accounts.listEvents(projectId, userId, EVENT_LIMIT);
  }

  /**
   * Designer preview signed in as a test account: checks the credentials and
   * returns the account with its draft role. No runtime token is issued.
   */
  async previewLogin(projectId: string, dto: RuntimeLoginDto) {
    const employeeCode = normalizeEmployeeCode(dto.employeeCode);
    const since = new Date(Date.now() - RUNTIME_LOGIN_FAILURE_WINDOW_MS);
    if (
      (await this.accounts.countFailures(projectId, employeeCode, since)) >=
      RUNTIME_LOGIN_MAX_FAILURES
    )
      throw new UnauthorizedException(
        'Too many failed sign-ins; try again in 15 minutes',
      );
    const account = await this.accounts.findByCode(projectId, employeeCode);
    if (
      !account ||
      !(await bcrypt.compare(dto.password, account.passwordHash))
    ) {
      await this.accounts.logEvent(projectId, {
        userId: account?.id,
        employeeCode,
        action: 'login_failed',
      });
      throw new UnauthorizedException('Invalid employee code or password');
    }
    if (account.status !== 'ACTIVE')
      throw new UnauthorizedException('Account is not active');
    await this.accounts.logEvent(projectId, {
      userId: account.id,
      employeeCode: account.employeeCode,
      action: 'preview_login',
    });
    const { passwordHash: _, ...record } = account;
    return serializeRuntimeAccount(record, {
      roles: await this.draftRoles(projectId),
    });
  }

  private async draftRoles(projectId: string): Promise<RuntimePolicyRole[]> {
    return (await buildRuntimeAccessPolicy(this.prisma, projectId)).roles;
  }

  /** Projects created before roles existed get the default roles. */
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

  private async findScreen(projectId: string, screenId: string) {
    const screen = await this.prisma.screen.findFirst({
      where: { id: screenId, projectId },
      select: { id: true },
    });
    if (!screen)
      throw new BadRequestException('Screen does not belong to this project');
  }
}

function isUniqueViolation(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}
