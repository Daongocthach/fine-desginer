import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { downsample } from './alarm-evaluator';
import type {
  AlarmEventsQueryDto,
  TagHistoryQueryDto,
  TagMonitoringDto,
} from './monitoring.dto';
import { MonitoringService } from './monitoring.service';

const NUMERIC_KINDS = new Set(['HIHI', 'HI', 'LO', 'LOLO']);
const MAX_RAW_SAMPLES = 50_000;

export interface AlarmEventView {
  id: string;
  alarmId: string;
  tagId: string;
  tagName: string | null;
  priority: number;
  message: string;
  value: unknown;
  raisedAt: string;
  clearedAt: string | null;
  ackedAt: string | null;
  ackedBy: string | null;
  /** ACTIVE (not cleared), CLEARED_UNACKED, or CLOSED (cleared and acknowledged). */
  state: 'ACTIVE' | 'CLEARED_UNACKED' | 'CLOSED';
}

/** Alarm definitions, alarm events (list, acknowledge) and historian queries of a project. */
@Injectable()
export class AlarmsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly monitoring?: MonitoringService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  async tagMonitoring(projectId: string, tagId: string) {
    const tag = await this.prisma.tag.findFirst({
      where: { id: tagId, projectId },
      select: {
        id: true,
        historyEnabled: true,
        historyDeadband: true,
        alarms: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!tag) throw new NotFoundException('Tag not found');
    return tag;
  }

  /** Alarm and history settings of every tag that has any (for the tag list). */
  async projectMonitoring(projectId: string) {
    const [alarms, historized] = await Promise.all([
      this.prisma.tagAlarm.groupBy({
        by: ['tagId'],
        where: { projectId },
        _count: { _all: true },
      }),
      this.prisma.tag.findMany({
        where: { projectId, historyEnabled: true },
        select: { id: true },
      }),
    ]);
    return {
      alarmCounts: Object.fromEntries(
        alarms.map((row) => [row.tagId, row._count._all]),
      ),
      historizedTagIds: historized.map((tag) => tag.id),
    };
  }

  async saveTagMonitoring(
    projectId: string,
    tagId: string,
    dto: TagMonitoringDto,
    actor?: { id?: string; name?: string },
  ) {
    const tag = await this.prisma.tag.findFirst({
      where: { id: tagId, projectId },
      select: { id: true, name: true },
    });
    if (!tag) throw new NotFoundException('Tag not found');
    for (const [index, alarm] of dto.alarms.entries()) {
      const kind = alarm.kind.toUpperCase();
      if (
        NUMERIC_KINDS.has(kind) &&
        (alarm.limit === undefined || alarm.limit === null)
      )
        throw new BadRequestException(
          `Alarm ${index + 1}: ${kind} needs a numeric limit`,
        );
      if (
        (kind === 'EQ' || kind === 'NE') &&
        (alarm.limit ?? null) === null &&
        !alarm.limitText
      )
        throw new BadRequestException(
          `Alarm ${index + 1}: ${kind} needs a value`,
        );
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.tag.update({
        where: { id: tagId },
        data: {
          historyEnabled: dto.historyEnabled,
          historyDeadband: dto.historyDeadband,
        },
      });
      const keep = dto.alarms.flatMap((alarm) => (alarm.id ? [alarm.id] : []));
      await tx.tagAlarm.deleteMany({
        where: { tagId, projectId, id: { notIn: keep } },
      });
      for (const alarm of dto.alarms) {
        const data = {
          kind: alarm.kind.toUpperCase(),
          limit: alarm.limit ?? null,
          limitText: alarm.limitText?.trim() || null,
          deadband: alarm.deadband ?? 0,
          delayMs: alarm.delayMs ?? 0,
          priority: alarm.priority ?? 2,
          message: alarm.message.trim(),
          enabled: alarm.enabled ?? true,
        };
        const existing = alarm.id
          ? await tx.tagAlarm.findFirst({
              where: { id: alarm.id, tagId, projectId },
              select: { id: true },
            })
          : null;
        if (existing)
          await tx.tagAlarm.update({ where: { id: existing.id }, data });
        else await tx.tagAlarm.create({ data: { ...data, projectId, tagId } });
      }
    });
    this.monitoring?.invalidate();
    this.audit?.log({
      action: 'tag.monitoring',
      projectId,
      userId: actor?.id,
      actor: actor?.name,
      target: tagId,
      detail: {
        tag: tag.name,
        alarms: dto.alarms.length,
        history: dto.historyEnabled,
      },
    });
    return this.tagMonitoring(projectId, tagId);
  }

  async events(
    projectId: string,
    query: AlarmEventsQueryDto,
  ): Promise<AlarmEventView[]> {
    const view = query.view ?? 'active';
    const raisedAt: Prisma.DateTimeFilter = {};
    if (query.from) raisedAt.gte = query.from;
    if (query.to) raisedAt.lte = query.to;
    const rows = await this.prisma.alarmEvent.findMany({
      where: {
        projectId,
        ...(view === 'active'
          ? { OR: [{ clearedAt: null }, { ackedAt: null }] }
          : {}),
        ...(Object.keys(raisedAt).length ? { raisedAt } : {}),
      },
      orderBy:
        view === 'active'
          ? [{ priority: 'asc' }, { raisedAt: 'desc' }]
          : { raisedAt: 'desc' },
      take: Math.min(1000, query.limit ?? (view === 'active' ? 500 : 200)),
    });
    const names = new Map(
      (
        await this.prisma.tag.findMany({
          where: { id: { in: [...new Set(rows.map((row) => row.tagId))] } },
          select: { id: true, name: true },
        })
      ).map((tag) => [tag.id, tag.name]),
    );
    return rows.map((row) => ({
      id: row.id,
      alarmId: row.alarmId,
      tagId: row.tagId,
      tagName: names.get(row.tagId) ?? null,
      priority: row.priority,
      message: row.message,
      value: row.value,
      raisedAt: row.raisedAt.toISOString(),
      clearedAt: row.clearedAt?.toISOString() ?? null,
      ackedAt: row.ackedAt?.toISOString() ?? null,
      ackedBy: row.ackedBy,
      state: !row.clearedAt
        ? 'ACTIVE'
        : !row.ackedAt
          ? 'CLEARED_UNACKED'
          : 'CLOSED',
    }));
  }

  /** Acknowledges events (all unacknowledged ones when `eventIds` is omitted). */
  async acknowledge(
    projectId: string,
    eventIds: string[] | undefined,
    actor: { id?: string; name: string },
  ) {
    const result = await this.prisma.alarmEvent.updateMany({
      where: {
        projectId,
        ackedAt: null,
        ...(eventIds ? { id: { in: eventIds } } : {}),
      },
      data: { ackedAt: new Date(), ackedBy: actor.name.slice(0, 200) },
    });
    this.audit?.log({
      action: 'alarm.ack',
      projectId,
      userId: actor.id,
      actor: actor.name,
      detail: {
        count: result.count,
        eventIds: eventIds?.slice(0, 50) ?? 'all',
      },
    });
    return { acknowledged: result.count };
  }

  /** History of tags between `from` and `to`, at most `maxPoints` points per tag. */
  async history(projectId: string, query: TagHistoryQueryDto) {
    const to = query.to ?? new Date();
    if (query.from >= to)
      throw new BadRequestException('from must be before to');
    const tags = await this.prisma.tag.findMany({
      where: { id: { in: query.tagIds }, projectId },
      select: { id: true, name: true, unit: true, historyEnabled: true },
    });
    const maxPoints = query.maxPoints ?? 1000;
    const series = await Promise.all(
      tags.map(async (tag) => {
        const rows = await this.prisma.tagSample.findMany({
          where: { tagId: tag.id, ts: { gte: query.from, lte: to } },
          orderBy: { ts: 'asc' },
          take: MAX_RAW_SAMPLES,
          select: { ts: true, valueNum: true, valueText: true, quality: true },
        });
        const points = rows.map((row) => ({
          ts: row.ts.getTime(),
          value: row.valueNum ?? row.valueText,
          quality: row.quality,
        }));
        return {
          tagId: tag.id,
          name: tag.name,
          unit: tag.unit,
          historyEnabled: tag.historyEnabled,
          truncated: rows.length === MAX_RAW_SAMPLES,
          points: downsample(points, maxPoints),
        };
      }),
    );
    return { from: query.from.toISOString(), to: to.toISOString(), series };
  }
}
