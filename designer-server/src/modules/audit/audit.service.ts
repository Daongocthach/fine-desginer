import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';

export interface AuditEntry {
  /** e.g. `tag.write`, `auth.login`, `auth.login_failed`, `release.publish`. */
  action: string;
  projectId?: string | null;
  userId?: string | null;
  /** Display name or username of who acted (kept even if the account is deleted). */
  actor?: string | null;
  target?: string | null;
  detail?: Record<string, unknown>;
  ip?: string | null;
}

export interface AuditQuery {
  projectId?: string;
  action?: string;
  from?: Date;
  to?: Date;
  limit?: number;
  /** `createdAt` of the last entry of the previous page (ISO). */
  before?: Date;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Audit trail: who wrote which tag, signed in, published, started/stopped a
 * project or acknowledged an alarm. Writing never fails the audited action.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  log(entry: AuditEntry): void {
    const uuid = (value?: string | null) =>
      value && UUID_RE.test(value) ? value : null;
    void this.prisma.auditLog
      .create({
        data: {
          action: entry.action.slice(0, 100),
          projectId: uuid(entry.projectId),
          userId: uuid(entry.userId),
          actor: entry.actor?.slice(0, 200) ?? null,
          target: entry.target?.slice(0, 255) ?? null,
          detail: (entry.detail ?? {}) as Prisma.InputJsonValue,
          ip: entry.ip?.slice(0, 100) ?? null,
        },
      })
      .catch((error: Error) =>
        this.logger.warn(
          `Audit entry ${entry.action} not saved: ${error.message}`,
        ),
      );
  }

  async list(query: AuditQuery) {
    const limit = Math.min(500, Math.max(1, query.limit ?? 100));
    const createdAt: Prisma.DateTimeFilter = {};
    if (query.from) createdAt.gte = query.from;
    if (query.to) createdAt.lte = query.to;
    if (query.before) createdAt.lt = query.before;
    const items = await this.prisma.auditLog.findMany({
      where: {
        ...(query.projectId ? { projectId: query.projectId } : {}),
        ...(query.action ? { action: { startsWith: query.action } } : {}),
        ...(Object.keys(createdAt).length ? { createdAt } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: limit + 1,
    });
    const more = items.length > limit;
    const page = more ? items.slice(0, limit) : items;
    return {
      items: page,
      nextBefore: more ? page[page.length - 1].createdAt.toISOString() : null,
    };
  }
}
