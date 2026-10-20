import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { CreateAccessTokenDto } from './dto/create-access-token.dto';

export const ACCESS_TOKEN_SCOPES = ['READ', 'WRITE'] as const;
export type AccessTokenScope = (typeof ACCESS_TOKEN_SCOPES)[number];

/** Recognisable prefix, so leaked tokens can be found by secret scanners. */
export const ACCESS_TOKEN_PREFIX = 'fdp_';
const MAX_ACTIVE_TOKENS = 20;
/** `lastUsedAt` is refreshed at most this often per token. */
const LAST_USED_RESOLUTION_MS = 60_000;

export interface AccessTokenAuth {
  user: AuthUser;
  scope: AccessTokenScope;
  tokenId: string;
}

export function hashAccessToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

const tokenSelect = {
  id: true,
  name: true,
  prefix: true,
  scope: true,
  expiresAt: true,
  lastUsedAt: true,
  createdAt: true,
} as const;

/**
 * Personal access tokens of external tools (MCP clients). The token is shown
 * once at creation; only its SHA-256 hash is stored.
 */
@Injectable()
export class AccessTokensService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  list(userId: string) {
    return this.prisma.personalAccessToken.findMany({
      where: { userId, revokedAt: null },
      select: tokenSelect,
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(user: AuthUser, dto: CreateAccessTokenDto) {
    const active = await this.prisma.personalAccessToken.count({
      where: { userId: user.id, revokedAt: null },
    });
    if (active >= MAX_ACTIVE_TOKENS)
      throw new BadRequestException(
        `Tối đa ${MAX_ACTIVE_TOKENS} token; hãy thu hồi token không dùng.`,
      );
    const token = ACCESS_TOKEN_PREFIX + randomBytes(32).toString('base64url');
    const created = await this.prisma.personalAccessToken.create({
      data: {
        userId: user.id,
        name: dto.name.trim(),
        tokenHash: hashAccessToken(token),
        prefix: token.slice(0, 12),
        scope: dto.scope,
        expiresAt: dto.expiresInDays
          ? new Date(Date.now() + dto.expiresInDays * 86_400_000)
          : null,
      },
      select: tokenSelect,
    });
    this.audit?.log({
      action: 'access_token.create',
      userId: user.id,
      actor: user.username,
      target: created.id,
      detail: { name: created.name, scope: created.scope },
    });
    return { ...created, token };
  }

  async revoke(user: AuthUser, id: string) {
    const { count } = await this.prisma.personalAccessToken.updateMany({
      where: { id, userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (!count) throw new NotFoundException('Access token not found');
    this.audit?.log({
      action: 'access_token.revoke',
      userId: user.id,
      actor: user.username,
      target: id,
    });
  }

  /** The user and scope of a valid token, or null. */
  async authenticate(token: string): Promise<AccessTokenAuth | null> {
    if (!token.startsWith(ACCESS_TOKEN_PREFIX) || token.length > 200)
      return null;
    const row = await this.prisma.personalAccessToken.findUnique({
      where: { tokenHash: hashAccessToken(token) },
      select: {
        id: true,
        scope: true,
        expiresAt: true,
        revokedAt: true,
        lastUsedAt: true,
        user: {
          select: {
            id: true,
            username: true,
            role: true,
            status: true,
            accessRole: {
              select: {
                rolePermissions: {
                  select: { permission: { select: { code: true } } },
                },
              },
            },
          },
        },
      },
    });
    const now = new Date();
    if (
      !row ||
      row.revokedAt ||
      (row.expiresAt && row.expiresAt <= now) ||
      row.user.status !== 'ACTIVE' ||
      !(ACCESS_TOKEN_SCOPES as readonly string[]).includes(row.scope)
    )
      return null;
    if (
      !row.lastUsedAt ||
      now.getTime() - row.lastUsedAt.getTime() > LAST_USED_RESOLUTION_MS
    )
      void this.prisma.personalAccessToken
        .update({ where: { id: row.id }, data: { lastUsedAt: now } })
        .catch(() => undefined);
    return {
      user: {
        id: row.user.id,
        username: row.user.username,
        role: row.user.role,
        permissions: row.user.accessRole.rolePermissions.map(
          (item) => item.permission.code,
        ),
        sessionId: `pat:${row.id}`,
      },
      scope: row.scope as AccessTokenScope,
      tokenId: row.id,
    };
  }
}
