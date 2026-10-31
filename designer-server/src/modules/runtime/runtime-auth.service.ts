import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { PrismaService } from '../../database/prisma.service';
import {
  RuntimeAccountsStore,
  type RuntimeAccount,
} from '../runtime-store/runtime-accounts.store';
import { RuntimeLoginDto, RuntimeRegisterDto } from './dto/runtime-auth.dto';
import {
  RuntimePolicyService,
  type RuntimeAccessPolicy,
  type RuntimePolicyRole,
} from './runtime-policy';
import {
  RUNTIME_JWT_AUDIENCE,
  RUNTIME_JWT_ISSUER,
  RUNTIME_LOGIN_FAILURE_WINDOW_MS,
  RUNTIME_LOGIN_MAX_FAILURES,
} from './runtime.constants';
import type { RuntimeJwtPayload } from './runtime-viewer.interface';

/** Equalizes login timing when the account does not exist. */
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(
  randomBytes(16).toString('hex'),
  12,
);

export interface RuntimeRequestMetadata {
  ipAddress?: string;
}

export interface RuntimeAccessInfo {
  projectId: string;
  projectName: string;
  /** Screen of the project's own sign-in design; null when it has none. */
  loginScreenId: string | null;
  allowRegister: boolean;
  requireApproval: boolean;
}

/** Account as returned by the API: never the password hash or token version. */
export interface SerializedRuntimeAccount {
  id: string;
  employeeCode: string;
  department: string | null;
  workshop: string | null;
  status: RuntimeAccount['status'];
  createdAt: Date;
  roleId: string;
  /** The role as published with the active release; null when that release does not have it. */
  role: Pick<RuntimePolicyRole, 'id' | 'code' | 'name' | 'permissions'> | null;
}

export interface RuntimeSession {
  accessToken: string;
  refreshToken: string;
  /** Lifetime of the refresh token (cookie max age). */
  refreshTtlDays: number;
  user: SerializedRuntimeAccount;
}

/** Employee codes are compared trimmed and upper-case. */
export function normalizeEmployeeCode(value: string): string {
  return value.trim().toUpperCase();
}

/**
 * Sign-in of a project's runtime accounts, stored in the project schema. Rules
 * (registration, approval, token lifetimes, roles) come from the active
 * release. Access tokens carry the project id, a separate audience and the
 * account's token version; refresh tokens rotate within a family, and reusing
 * one ends the whole family.
 */
@Injectable()
export class RuntimeAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly accounts: RuntimeAccountsStore,
    private readonly policies: RuntimePolicyService,
  ) {}

  async accessInfo(projectId: string): Promise<RuntimeAccessInfo> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, name: true },
    });
    if (!project) throw new NotFoundException('Project not found');
    const policy = await this.policies.current(projectId);
    return {
      projectId: project.id,
      projectName: project.name,
      loginScreenId: policy.loginScreenId,
      allowRegister: policy.registration.allowed,
      requireApproval: policy.registration.requireApproval,
    };
  }

  /** Self-registration. With approval required the account waits (PENDING) and no session is issued. */
  async register(
    projectId: string,
    dto: RuntimeRegisterDto,
    metadata: RuntimeRequestMetadata,
  ) {
    const policy = await this.policies.current(projectId);
    if (!policy.registration.allowed)
      throw new ForbiddenException('Registration is disabled for this project');
    const roleId = policy.registration.defaultRoleId;
    if (!roleId)
      throw new ForbiddenException('The project has no runtime role');
    const account = await this.accounts.createUser(projectId, {
      employeeCode: normalizeEmployeeCode(dto.employeeCode),
      passwordHash: await bcrypt.hash(dto.password, 12),
      department: dto.department.trim(),
      workshop: dto.workshop.trim(),
      roleId,
      status: policy.registration.requireApproval ? 'PENDING' : 'ACTIVE',
    });
    await this.accounts.logEvent(projectId, {
      userId: account.id,
      employeeCode: account.employeeCode,
      action: 'register',
      ipAddress: metadata.ipAddress,
    });
    return {
      user: serializeRuntimeAccount(account, policy),
      pendingApproval: account.status === 'PENDING',
    };
  }

  async login(
    projectId: string,
    dto: RuntimeLoginDto,
    metadata: RuntimeRequestMetadata,
  ): Promise<RuntimeSession> {
    const policy = await this.policies.current(projectId);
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
    // Always run bcrypt so response time does not reveal whether the account exists.
    const passwordMatches = await bcrypt.compare(
      dto.password,
      account?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );
    if (!account || !passwordMatches) {
      await this.accounts.logEvent(projectId, {
        userId: account?.id,
        employeeCode,
        action: 'login_failed',
        ipAddress: metadata.ipAddress,
      });
      throw new UnauthorizedException('Invalid employee code or password');
    }
    // Status is only revealed after the password matched.
    if (account.status === 'PENDING')
      throw new ForbiddenException('Account is waiting for approval');
    if (account.status !== 'ACTIVE')
      throw new ForbiddenException('Account is locked');

    await this.accounts.pruneTokens(projectId, account.id);
    await this.accounts.logEvent(projectId, {
      userId: account.id,
      employeeCode,
      action: 'login',
      ipAddress: metadata.ipAddress,
    });
    const { passwordHash: _, ...record } = account;
    return this.issue(projectId, record, policy, randomUUID());
  }

  /** Rotates the refresh token. Each refresh extends the session by the refresh lifetime. */
  async refresh(
    projectId: string,
    rawRefreshToken: string,
  ): Promise<RuntimeSession> {
    const stored = await this.accounts.findRefreshToken(
      projectId,
      hashToken(rawRefreshToken),
    );
    if (!stored) throw new UnauthorizedException('Invalid refresh token');
    if (stored.usedAt) {
      await this.accounts.deleteTokenFamily(projectId, stored.familyId);
      throw new UnauthorizedException('Refresh token reuse detected');
    }
    const account = await this.accounts.findById(projectId, stored.userId);
    if (
      stored.expiresAt <= new Date() ||
      !account ||
      account.status !== 'ACTIVE'
    ) {
      await this.accounts.deleteTokenFamily(projectId, stored.familyId);
      throw new UnauthorizedException('Refresh session expired or revoked');
    }
    const policy = await this.policies.current(projectId);
    const next = generateRefreshToken();
    const consumed = await this.accounts.transaction(async (db) => {
      if (!(await this.accounts.consumeRefreshToken(projectId, stored.id, db)))
        return false;
      await this.accounts.insertRefreshToken(
        projectId,
        {
          userId: account.id,
          familyId: stored.familyId,
          tokenHash: hashToken(next),
          expiresAt: refreshExpiry(policy),
        },
        db,
      );
      return true;
    });
    if (!consumed) {
      await this.accounts.deleteTokenFamily(projectId, stored.familyId);
      throw new UnauthorizedException('Refresh token reuse detected');
    }
    return {
      accessToken: await this.issueAccessToken(projectId, account, policy),
      refreshToken: next,
      refreshTtlDays: policy.tokens.refreshTtlDays,
      user: serializeRuntimeAccount(account, policy),
    };
  }

  async logout(projectId: string, rawRefreshToken?: string) {
    if (!rawRefreshToken) return;
    const stored = await this.accounts.findRefreshToken(
      projectId,
      hashToken(rawRefreshToken),
    );
    if (stored)
      await this.accounts.deleteTokenFamily(projectId, stored.familyId);
  }

  /** Verifies a runtime access token; undefined when it is not a valid runtime token. */
  async verifyAccessToken(
    token: string,
  ): Promise<RuntimeJwtPayload | undefined> {
    try {
      const payload = await this.jwt.verifyAsync<RuntimeJwtPayload>(token, {
        secret: this.config.getOrThrow<string>('JWT_SECRET'),
        issuer: RUNTIME_JWT_ISSUER,
        audience: RUNTIME_JWT_AUDIENCE,
      });
      return payload.typ === 'runtime' &&
        payload.pid &&
        payload.sub &&
        Number.isInteger(payload.tv)
        ? payload
        : undefined;
    } catch {
      return undefined;
    }
  }

  /**
   * The account behind a verified token, read on every request so locking the
   * account, a new password or deleting it takes effect at once.
   */
  async tokenAccount(
    payload: RuntimeJwtPayload,
  ): Promise<RuntimeAccount | undefined> {
    const account = await this.accounts
      .findById(payload.pid, payload.sub)
      .catch(() => undefined);
    return account &&
      account.status === 'ACTIVE' &&
      account.tokenVersion === payload.tv
      ? account
      : undefined;
  }

  private async issue(
    projectId: string,
    account: RuntimeAccount,
    policy: RuntimeAccessPolicy,
    familyId: string,
  ): Promise<RuntimeSession> {
    const refreshToken = generateRefreshToken();
    await this.accounts.insertRefreshToken(projectId, {
      userId: account.id,
      familyId,
      tokenHash: hashToken(refreshToken),
      expiresAt: refreshExpiry(policy),
    });
    return {
      accessToken: await this.issueAccessToken(projectId, account, policy),
      refreshToken,
      refreshTtlDays: policy.tokens.refreshTtlDays,
      user: serializeRuntimeAccount(account, policy),
    };
  }

  private issueAccessToken(
    projectId: string,
    account: RuntimeAccount,
    policy: RuntimeAccessPolicy,
  ) {
    const payload: Omit<RuntimeJwtPayload, 'exp'> & { jti: string } = {
      sub: account.id,
      pid: projectId,
      tv: account.tokenVersion,
      typ: 'runtime',
      jti: randomUUID(),
    };
    return this.jwt.signAsync(payload, {
      expiresIn: `${policy.tokens.accessTtlMinutes}m`,
      issuer: RUNTIME_JWT_ISSUER,
      audience: RUNTIME_JWT_AUDIENCE,
    });
  }
}

export function serializeRuntimeAccount(
  account: RuntimeAccount,
  policy: Pick<RuntimeAccessPolicy, 'roles'>,
): SerializedRuntimeAccount {
  const role = policy.roles.find((item) => item.id === account.roleId);
  return {
    id: account.id,
    employeeCode: account.employeeCode,
    department: account.department,
    workshop: account.workshop,
    status: account.status,
    createdAt: account.createdAt,
    roleId: account.roleId,
    role: role
      ? {
          id: role.id,
          code: role.code,
          name: role.name,
          permissions: role.permissions,
        }
      : null,
  };
}

function refreshExpiry(policy: RuntimeAccessPolicy): Date {
  return new Date(
    Date.now() + policy.tokens.refreshTtlDays * 24 * 60 * 60 * 1000,
  );
}

function generateRefreshToken() {
  return randomBytes(64).toString('base64url');
}

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}
