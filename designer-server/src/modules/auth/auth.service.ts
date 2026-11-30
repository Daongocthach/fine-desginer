import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

const publicUserSelect = {
  id: true,
  username: true,
  displayName: true,
  role: true,
  createdAt: true,
  updatedAt: true,
  status: true,
  accessRole: {
    select: {
      rolePermissions: {
        select: { permission: { select: { code: true } } },
      },
    },
  },
} satisfies Prisma.UserSelect;

/** Cost-12 hash of a random value; only used to equalize login timing. */
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(
  randomBytes(16).toString('hex'),
  12,
);

type SelectedPublicUser = Prisma.UserGetPayload<{
  select: typeof publicUserSelect;
}>;

export interface SessionMetadata {
  userAgent?: string;
  ipAddress?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  async register(dto: RegisterDto, metadata: SessionMetadata) {
    if (this.config.get<boolean>('ALLOW_REGISTRATION') === false)
      throw new ForbiddenException(
        'Self-registration is disabled; ask an administrator for an account',
      );
    const username = dto.username.trim().toLowerCase();
    if (await this.prisma.user.findUnique({ where: { username } })) {
      throw new ConflictException('Username is already registered');
    }
    const user = await this.prisma.user.create({
      data: {
        username,
        displayName: dto.displayName.trim(),
        passwordHash: await bcrypt.hash(dto.password, 12),
      },
      select: publicUserSelect,
    });
    this.audit?.log({
      action: 'auth.register',
      userId: user.id,
      actor: username,
      target: username,
      ip: metadata.ipAddress,
    });
    return this.issueSession(this.serializeUser(user), metadata);
  }

  async login(dto: LoginDto, metadata: SessionMetadata) {
    const username = dto.username.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { username },
      select: { ...publicUserSelect, passwordHash: true },
    });
    // Always run bcrypt so response time does not reveal whether a user exists.
    const passwordMatches = await bcrypt.compare(
      dto.password,
      user?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );
    if (!user || user.status !== 'ACTIVE' || !passwordMatches) {
      this.audit?.log({
        action: 'auth.login_failed',
        userId: user?.id,
        actor: username,
        target: username,
        ip: metadata.ipAddress,
      });
      throw new UnauthorizedException('Invalid username or password');
    }
    this.audit?.log({
      action: 'auth.login',
      userId: user.id,
      actor: username,
      target: username,
      ip: metadata.ipAddress,
    });
    const { passwordHash: _, ...selectedUser } = user;
    return this.issueSession(
      this.serializeUser(selectedUser),
      metadata,
      dto.remember !== false,
    );
  }

  async refresh(rawRefreshToken: string) {
    const tokenHash = this.hashToken(rawRefreshToken);
    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        session: { include: { user: { select: publicUserSelect } } },
      },
    });

    if (!storedToken) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const now = new Date();
    if (storedToken.usedAt || storedToken.revokedAt) {
      await this.revokeSession(storedToken.sessionId);
      throw new UnauthorizedException('Refresh token reuse detected');
    }

    if (
      storedToken.expiresAt <= now ||
      storedToken.session.expiresAt <= now ||
      storedToken.session.revokedAt ||
      storedToken.session.user.status !== 'ACTIVE'
    ) {
      await this.revokeSession(storedToken.sessionId);
      throw new UnauthorizedException('Refresh session expired or revoked');
    }

    const nextRefreshToken = this.generateRefreshToken();
    try {
      await this.prisma.$transaction(async (transaction) => {
        const consumed = await transaction.refreshToken.updateMany({
          where: {
            id: storedToken.id,
            usedAt: null,
            revokedAt: null,
          },
          data: { usedAt: now },
        });
        if (consumed.count !== 1) {
          throw new UnauthorizedException('Refresh token reuse detected');
        }
        await transaction.refreshToken.create({
          data: {
            sessionId: storedToken.sessionId,
            tokenHash: this.hashToken(nextRefreshToken),
            expiresAt: storedToken.session.expiresAt,
          },
        });
      });
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        await this.revokeSession(storedToken.sessionId);
      }
      throw error;
    }

    const safeUser = this.serializeUser(storedToken.session.user);
    return {
      accessToken: await this.issueAccessToken(safeUser, storedToken.sessionId),
      refreshToken: nextRefreshToken,
      persistent: storedToken.session.persistent,
      user: safeUser,
    };
  }

  async logout(rawRefreshToken?: string) {
    if (!rawRefreshToken) return;
    const tokenHash = this.hashToken(rawRefreshToken);
    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      select: { sessionId: true },
    });
    if (storedToken) await this.revokeSession(storedToken.sessionId);
  }

  async me(user: AuthUser) {
    const account = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: publicUserSelect,
    });
    return this.serializeUser(account);
  }

  async updateProfile(user: AuthUser, dto: UpdateProfileDto) {
    const account = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        displayName: dto.displayName?.trim(),
      },
      select: publicUserSelect,
    });
    return this.serializeUser(account);
  }

  async changePassword(user: AuthUser, dto: ChangePasswordDto) {
    const account = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { passwordHash: true },
    });
    if (!(await bcrypt.compare(dto.currentPassword, account.passwordHash))) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    const now = new Date();
    const passwordHash = await bcrypt.hash(dto.newPassword, 12);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash },
      }),
      this.prisma.authSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: now },
      }),
      this.prisma.refreshToken.updateMany({
        where: { session: { userId: user.id }, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);
  }

  /**
   * Deletes the signed-in account after checking its password. Refused while it
   * is the last active administrator or still owns projects (their members and
   * runtimes must not disappear with it). Sessions, tokens and memberships go
   * with the account (cascade).
   */
  async deleteAccount(user: AuthUser, dto: DeleteAccountDto) {
    const account = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { username: true, passwordHash: true, role: true, status: true },
    });
    if (!(await bcrypt.compare(dto.password, account.passwordHash))) {
      throw new UnauthorizedException({
        code: 'INVALID_PASSWORD',
        message: 'Current password is incorrect',
      });
    }
    if (account.role === Role.ADMIN && account.status === 'ACTIVE') {
      const otherAdmins = await this.prisma.user.count({
        where: { id: { not: user.id }, role: Role.ADMIN, status: 'ACTIVE' },
      });
      if (otherAdmins === 0) {
        throw new ConflictException({
          code: 'LAST_ADMIN',
          message: 'At least one active administrator is required',
        });
      }
    }
    const ownedProjects = await this.prisma.project.count({
      where: { ownerId: user.id },
    });
    if (ownedProjects > 0) {
      throw new ConflictException({
        code: 'OWNS_PROJECTS',
        message: `Delete your ${ownedProjects} project(s) before deleting your account`,
      });
    }
    await this.prisma.user.delete({ where: { id: user.id } });
    this.audit?.log({
      action: 'auth.account_deleted',
      userId: user.id,
      actor: account.username,
      target: account.username,
    });
  }

  private serializeUser(user: SelectedPublicUser) {
    const { accessRole, ...publicUser } = user;
    return {
      ...publicUser,
      permissions: accessRole.rolePermissions.map(
        (item) => item.permission.code,
      ),
    };
  }

  private async issueSession(
    user: {
      id: string;
      username: string;
      role: string;
      permissions: string[];
    },
    metadata: SessionMetadata,
    persistent = true,
  ) {
    const refreshToken = this.generateRefreshToken();
    // Without "remember me" the session also ends server-side after a working shift.
    const ttlMs = persistent
      ? this.config.get<number>('REFRESH_TOKEN_TTL_DAYS', 7) *
        24 *
        60 *
        60 *
        1000
      : this.config.get<number>('SESSION_TOKEN_TTL_HOURS', 12) * 60 * 60 * 1000;
    const expiresAt = new Date(Date.now() + ttlMs);
    const session = await this.prisma.authSession.create({
      data: {
        userId: user.id,
        expiresAt,
        persistent,
        userAgent: metadata.userAgent?.slice(0, 500),
        ipAddress: metadata.ipAddress?.slice(0, 100),
        refreshTokens: {
          create: {
            tokenHash: this.hashToken(refreshToken),
            expiresAt,
          },
        },
      },
    });
    return {
      accessToken: await this.issueAccessToken(user, session.id),
      refreshToken,
      persistent,
      user,
    };
  }

  private issueAccessToken(
    user: { id: string; username: string; role: string },
    sessionId: string,
  ) {
    return this.jwt.signAsync(
      {
        sub: user.id,
        username: user.username,
        role: user.role,
        sid: sessionId,
        jti: randomUUID(),
      },
      {
        expiresIn: this.config.get<string>('JWT_EXPIRES_IN', '15m') as never,
        issuer: 'fine-design-server',
        audience: 'fine-design-api',
      },
    );
  }

  private generateRefreshToken() {
    return randomBytes(64).toString('base64url');
  }

  private hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private async revokeSession(sessionId: string) {
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.authSession.updateMany({
        where: { id: sessionId, revokedAt: null },
        data: { revokedAt: now },
      }),
      this.prisma.refreshToken.updateMany({
        where: { sessionId, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);
  }
}
