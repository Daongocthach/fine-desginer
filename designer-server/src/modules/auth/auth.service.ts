import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

const publicUserSelect = {
  id: true,
  email: true,
  displayName: true,
  role: true,
  createdAt: true,
  updatedAt: true,
  status: true,
} satisfies Prisma.UserSelect;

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
  ) {}

  async register(dto: RegisterDto, metadata: SessionMetadata) {
    const email = dto.email.trim().toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email } })) {
      throw new ConflictException('Email is already registered');
    }
    const user = await this.prisma.user.create({
      data: {
        email,
        username: `${email.slice(0, 80)}-${randomUUID().slice(0, 8)}`,
        displayName: dto.displayName.trim(),
        passwordHash: await bcrypt.hash(dto.password, 12),
      },
      select: publicUserSelect,
    });
    return this.issueSession(user, metadata);
  }

  async login(dto: LoginDto, metadata: SessionMetadata) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.trim().toLowerCase() },
    });
    if (
      !user ||
      user.status !== 'ACTIVE' ||
      !(await bcrypt.compare(dto.password, user.passwordHash))
    ) {
      throw new UnauthorizedException('Invalid email or password');
    }
    const { passwordHash: _, ...safeUser } = user;
    return this.issueSession(safeUser, metadata);
  }

  private inFlightRefreshes = new Map<
    string,
    Promise<{
      accessToken: string;
      refreshToken: string;
      user: Prisma.UserGetPayload<{ select: typeof publicUserSelect }>;
    }>
  >();
  private rotationGraceCache = new Map<
    string,
    {
      result: {
        accessToken: string;
        refreshToken: string;
        user: Prisma.UserGetPayload<{ select: typeof publicUserSelect }>;
      };
      expiresAt: number;
      sessionId: string;
    }
  >();

  private pruneGraceCache() {
    const now = Date.now();
    for (const [key, val] of this.rotationGraceCache.entries()) {
      if (val.expiresAt <= now) {
        this.rotationGraceCache.delete(key);
      }
    }
  }

  async refresh(rawRefreshToken: string) {
    const tokenHash = this.hashToken(rawRefreshToken);

    // 1. Deduplicate concurrent in-flight refresh requests with the same token
    const inFlight = this.inFlightRefreshes.get(tokenHash);
    if (inFlight) {
      return inFlight;
    }

    // 2. Return cached rotation result if within the 15-second grace window
    this.pruneGraceCache();
    const cached = this.rotationGraceCache.get(tokenHash);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.result;
    }

    const refreshPromise = this.performRefresh(rawRefreshToken, tokenHash);
    this.inFlightRefreshes.set(tokenHash, refreshPromise);
    try {
      const result = await refreshPromise;
      // Cache rotation result for 15s to tolerate immediate duplicate calls or race conditions
      const stored = await this.prisma.refreshToken.findUnique({
        where: { tokenHash },
        select: { sessionId: true },
      });
      if (stored?.sessionId) {
        this.rotationGraceCache.set(tokenHash, {
          result,
          expiresAt: Date.now() + 15_000,
          sessionId: stored.sessionId,
        });
      }
      return result;
    } finally {
      this.inFlightRefreshes.delete(tokenHash);
    }
  }

  private async performRefresh(rawRefreshToken: string, tokenHash: string) {
    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { session: { include: { user: true } } },
    });

    if (!storedToken) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const now = new Date();
    if (storedToken.usedAt || storedToken.revokedAt) {
      // Check if this used token is still within the grace cache
      const cached = this.rotationGraceCache.get(tokenHash);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.result;
      }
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
        const cached = this.rotationGraceCache.get(tokenHash);
        if (cached && cached.expiresAt > Date.now()) {
          return cached.result;
        }
        await this.revokeSession(storedToken.sessionId);
      }
      throw error;
    }

    const { passwordHash: _, ...safeUser } = storedToken.session.user;
    return {
      accessToken: await this.issueAccessToken(safeUser, storedToken.sessionId),
      refreshToken: nextRefreshToken,
      user: safeUser,
    };
  }

  async logout(rawRefreshToken?: string) {
    if (!rawRefreshToken) return;
    const tokenHash = this.hashToken(rawRefreshToken);
    this.rotationGraceCache.delete(tokenHash);
    this.inFlightRefreshes.delete(tokenHash);
    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      select: { sessionId: true },
    });
    if (storedToken) await this.revokeSession(storedToken.sessionId);
  }

  me(user: AuthUser) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: publicUserSelect,
    });
  }

  async updateProfile(user: AuthUser, dto: UpdateProfileDto) {
    const email = dto.email?.trim().toLowerCase();
    if (email) {
      const existing = await this.prisma.user.findFirst({
        where: { email, id: { not: user.id } },
        select: { id: true },
      });
      if (existing) throw new ConflictException('Email is already registered');
    }
    return this.prisma.user.update({
      where: { id: user.id },
      data: {
        email,
        displayName: dto.displayName?.trim(),
      },
      select: publicUserSelect,
    });
  }

  async changePassword(user: AuthUser, dto: ChangePasswordDto) {
    const account = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { passwordHash: true },
    });
    if (!(await bcrypt.compare(dto.currentPassword, account.passwordHash))) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(dto.newPassword, 12) },
    });
  }

  private async issueSession(
    user: { id: string; email: string; role: string },
    metadata: SessionMetadata,
  ) {
    const refreshToken = this.generateRefreshToken();
    const expiresAt = new Date(
      Date.now() +
        this.config.get<number>('REFRESH_TOKEN_TTL_DAYS', 7) *
          24 *
          60 *
          60 *
          1000,
    );
    const session = await this.prisma.authSession.create({
      data: {
        userId: user.id,
        expiresAt,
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
      user,
    };
  }

  private issueAccessToken(
    user: { id: string; email: string; role: string },
    sessionId: string,
  ) {
    return this.jwt.signAsync(
      {
        sub: user.id,
        email: user.email,
        role: user.role,
        sid: sessionId,
        jti: randomUUID(),
      },
      {
        expiresIn: this.config.get<string>('JWT_EXPIRES_IN', '15m') as never,
        issuer: 'fine-designer-server',
        audience: 'fine-designer-api',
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
