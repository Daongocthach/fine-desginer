import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { PrismaService } from '../../database/prisma.service';
import { RuntimeLoginDto, RuntimeRegisterDto } from './dto/runtime-auth.dto';
import {
  RUNTIME_JWT_AUDIENCE,
  RUNTIME_JWT_ISSUER,
  type RuntimeAuthMode,
} from './runtime.constants';
import type { RuntimeJwtPayload } from './runtime-viewer.interface';

export const runtimeUserSelect = {
  id: true,
  projectId: true,
  username: true,
  displayName: true,
  status: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  role: { select: { id: true, code: true, name: true, canWrite: true } },
} satisfies Prisma.ProjectRuntimeUserSelect;

export type RuntimeUserRecord = Prisma.ProjectRuntimeUserGetPayload<{
  select: typeof runtimeUserSelect;
}>;

/** Equalizes login timing when the account does not exist. */
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(
  randomBytes(16).toString('hex'),
  12,
);

export interface RuntimeSessionMetadata {
  userAgent?: string;
  ipAddress?: string;
}

export interface RuntimeAccessInfo {
  projectId: string;
  mode: RuntimeAuthMode;
  allowRegister: boolean;
  /** Only shown when the project has its own login (PROJECT/PUBLIC). */
  projectName: string | null;
}

/**
 * Sign-in of a project's runtime accounts. Mirrors the designer AuthService
 * (bcrypt, rotating refresh tokens with reuse detection, revocable sessions),
 * but tokens carry the project id and a separate audience, so they are
 * rejected by the designer API and by every other project.
 */
@Injectable()
export class RuntimeAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async accessInfo(projectId: string): Promise<RuntimeAccessInfo> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        name: true,
        runtimeAuthMode: true,
        runtimeAllowRegister: true,
      },
    });
    if (!project) throw new NotFoundException('Project not found');
    const mode = project.runtimeAuthMode as RuntimeAuthMode;
    return {
      projectId: project.id,
      mode,
      allowRegister: mode !== 'DESIGNER' && project.runtimeAllowRegister,
      projectName: mode === 'DESIGNER' ? null : project.name,
    };
  }

  /** Self-registration: the account waits for approval (PENDING), so no session is issued. */
  async register(projectId: string, dto: RuntimeRegisterDto) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: {
        runtimeAuthMode: true,
        runtimeAllowRegister: true,
        runtimeDefaultRoleId: true,
      },
    });
    if (!project) throw new NotFoundException('Project not found');
    if (project.runtimeAuthMode === 'DESIGNER' || !project.runtimeAllowRegister)
      throw new ForbiddenException('Registration is disabled for this project');

    const roleId =
      project.runtimeDefaultRoleId ??
      (
        await this.prisma.projectRuntimeRole.findFirst({
          where: { projectId },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          select: { id: true },
        })
      )?.id;
    if (!roleId) throw new ConflictException('The project has no runtime role');

    const username = dto.username.trim().toLowerCase();
    try {
      const user = await this.prisma.projectRuntimeUser.create({
        data: {
          projectId,
          username,
          displayName: dto.displayName.trim(),
          passwordHash: await bcrypt.hash(dto.password, 12),
          roleId,
          status: 'PENDING',
        },
        select: runtimeUserSelect,
      });
      return { user: serializeRuntimeUser(user), pendingApproval: true };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException('Username is already registered');
      throw error;
    }
  }

  async login(
    projectId: string,
    dto: RuntimeLoginDto,
    metadata: RuntimeSessionMetadata,
  ) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { runtimeAuthMode: true },
    });
    if (!project) throw new NotFoundException('Project not found');
    if (project.runtimeAuthMode === 'DESIGNER')
      throw new ForbiddenException(
        'This project uses designer accounts for runtime',
      );

    const user = await this.prisma.projectRuntimeUser.findUnique({
      where: {
        projectId_username: {
          projectId,
          username: dto.username.trim().toLowerCase(),
        },
      },
      select: { ...runtimeUserSelect, passwordHash: true },
    });
    const passwordMatches = await bcrypt.compare(
      dto.password,
      user?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );
    if (!user || !passwordMatches)
      throw new UnauthorizedException('Invalid username or password');
    // Status is only revealed after the password matched.
    if (user.status === 'PENDING')
      throw new ForbiddenException('Account is waiting for approval');
    if (user.status !== 'ACTIVE')
      throw new ForbiddenException('Account is disabled');

    const { passwordHash: _, ...record } = user;
    await this.prisma.projectRuntimeUser.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    return this.issueSession(record, metadata);
  }

  async refresh(projectId: string, rawRefreshToken: string) {
    const stored = await this.prisma.projectRuntimeRefreshToken.findUnique({
      where: { tokenHash: hashToken(rawRefreshToken) },
      include: {
        session: { include: { user: { select: runtimeUserSelect } } },
      },
    });
    if (!stored || stored.session.user.projectId !== projectId)
      throw new UnauthorizedException('Invalid refresh token');

    const now = new Date();
    if (stored.usedAt || stored.revokedAt) {
      await this.revokeSession(stored.sessionId);
      throw new UnauthorizedException('Refresh token reuse detected');
    }
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { runtimeAuthMode: true },
    });
    if (
      stored.expiresAt <= now ||
      stored.session.expiresAt <= now ||
      stored.session.revokedAt ||
      stored.session.user.status !== 'ACTIVE' ||
      !project ||
      project.runtimeAuthMode === 'DESIGNER'
    ) {
      await this.revokeSession(stored.sessionId);
      throw new UnauthorizedException('Refresh session expired or revoked');
    }

    const next = generateRefreshToken();
    try {
      await this.prisma.$transaction(async (tx) => {
        const consumed = await tx.projectRuntimeRefreshToken.updateMany({
          where: { id: stored.id, usedAt: null, revokedAt: null },
          data: { usedAt: now },
        });
        if (consumed.count !== 1)
          throw new UnauthorizedException('Refresh token reuse detected');
        await tx.projectRuntimeRefreshToken.create({
          data: {
            sessionId: stored.sessionId,
            tokenHash: hashToken(next),
            expiresAt: stored.session.expiresAt,
          },
        });
      });
    } catch (error) {
      if (error instanceof UnauthorizedException)
        await this.revokeSession(stored.sessionId);
      throw error;
    }
    return {
      accessToken: await this.issueAccessToken(
        stored.session.user,
        stored.sessionId,
      ),
      refreshToken: next,
      user: serializeRuntimeUser(stored.session.user),
    };
  }

  async logout(projectId: string, rawRefreshToken?: string) {
    if (!rawRefreshToken) return;
    const stored = await this.prisma.projectRuntimeRefreshToken.findUnique({
      where: { tokenHash: hashToken(rawRefreshToken) },
      select: {
        sessionId: true,
        session: { select: { user: { select: { projectId: true } } } },
      },
    });
    if (stored && stored.session.user.projectId === projectId)
      await this.revokeSession(stored.sessionId);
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
      return payload.typ === 'runtime' && payload.pid && payload.sid
        ? payload
        : undefined;
    } catch {
      return undefined;
    }
  }

  /**
   * The account behind a verified token, read from the database on every
   * request so disabling the account, a role change or a revoked session takes
   * effect at once.
   */
  async sessionUser(
    payload: RuntimeJwtPayload,
  ): Promise<RuntimeUserRecord | undefined> {
    const session = await this.prisma.projectRuntimeSession.findFirst({
      where: {
        id: payload.sid,
        userId: payload.sub,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        user: { status: 'ACTIVE', projectId: payload.pid },
      },
      select: { user: { select: runtimeUserSelect } },
    });
    return session?.user;
  }

  async revokeUserSessions(
    userId: string,
    tx: Prisma.TransactionClient = this.prisma,
  ) {
    const now = new Date();
    await tx.projectRuntimeSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now },
    });
    await tx.projectRuntimeRefreshToken.updateMany({
      where: { session: { userId }, revokedAt: null },
      data: { revokedAt: now },
    });
  }

  private async issueSession(
    user: RuntimeUserRecord,
    metadata: RuntimeSessionMetadata,
  ) {
    const refreshToken = generateRefreshToken();
    const expiresAt = new Date(
      Date.now() +
        this.config.get<number>('REFRESH_TOKEN_TTL_DAYS', 7) *
          24 *
          60 *
          60 *
          1000,
    );
    const session = await this.prisma.projectRuntimeSession.create({
      data: {
        userId: user.id,
        expiresAt,
        userAgent: metadata.userAgent?.slice(0, 500),
        ipAddress: metadata.ipAddress?.slice(0, 100),
        refreshTokens: {
          create: { tokenHash: hashToken(refreshToken), expiresAt },
        },
      },
    });
    return {
      accessToken: await this.issueAccessToken(user, session.id),
      refreshToken,
      user: serializeRuntimeUser(user),
    };
  }

  private issueAccessToken(user: RuntimeUserRecord, sessionId: string) {
    const payload: Omit<RuntimeJwtPayload, 'exp'> & { jti: string } = {
      sub: user.id,
      pid: user.projectId,
      sid: sessionId,
      typ: 'runtime',
      jti: randomUUID(),
    };
    return this.jwt.signAsync(payload, {
      expiresIn: this.config.get<string>('JWT_EXPIRES_IN', '15m') as never,
      issuer: RUNTIME_JWT_ISSUER,
      audience: RUNTIME_JWT_AUDIENCE,
    });
  }

  private async revokeSession(sessionId: string) {
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.projectRuntimeSession.updateMany({
        where: { id: sessionId, revokedAt: null },
        data: { revokedAt: now },
      }),
      this.prisma.projectRuntimeRefreshToken.updateMany({
        where: { sessionId, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);
  }
}

export function serializeRuntimeUser(user: RuntimeUserRecord) {
  return {
    id: user.id,
    projectId: user.projectId,
    username: user.username,
    displayName: user.displayName,
    status: user.status,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    role: user.role,
  };
}

function generateRefreshToken() {
  return randomBytes(64).toString('base64url');
}

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}
