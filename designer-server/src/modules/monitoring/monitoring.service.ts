import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { TagValueStore } from '../datasources/tag-value-store.service';
import { TagValuesService } from '../datasources/tag-values.service';
import {
  evaluateAlarm,
  sampleParts,
  shouldStoreSample,
  type AlarmState,
} from './alarm-evaluator';

export const MONITOR_INTERVAL_MS = 1000;
const CONFIG_REFRESH_MS = 10_000;
const RETENTION_INTERVAL_MS = 60 * 60_000;
const LEASE_KEY = '__monitoring__';
const SAMPLE_MIN_INTERVAL_MS = 1000;
const SAMPLE_HEARTBEAT_MS = 60_000;

interface MonitoredAlarm {
  id: string;
  projectId: string;
  tagId: string;
  kind: string;
  limit: number | null;
  limitText: string | null;
  deadband: number;
  delayMs: number;
  priority: number;
  message: string;
}

interface MonitoredProject {
  alarms: MonitoredAlarm[];
  /** Historized tags and their deadband. */
  history: Map<string, number>;
  tagIds: string[];
}

/**
 * Alarm engine and historian of running projects. One API instance at a time
 * holds the monitoring lease; it reads the monitored tags every second through
 * the shared tag value path (so the collector keeps them current even when no
 * screen is open), raises and clears alarm events and stores history samples.
 */
@Injectable()
export class MonitoringService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MonitoringService.name);
  private timer?: NodeJS.Timeout;
  private running = false;
  private projects = new Map<string, MonitoredProject>();
  private configLoadedAt = 0;
  private retentionAt = 0;
  private owner = false;
  /** Alarm state by alarm id (restored from open events when the lease is taken). */
  private readonly states = new Map<
    string,
    AlarmState & { eventId?: string }
  >();
  private readonly lastSamples = new Map<
    string,
    { value: unknown; quality: string; at: number }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly values: TagValuesService,
    private readonly store: TagValueStore,
    @Optional() private readonly config?: ConfigService,
  ) {}

  onModuleInit(): void {
    if (this.config?.get<boolean>('MONITORING_ENABLED') === false) return;
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.tick(), MONITOR_INTERVAL_MS);
    this.timer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.timer);
    if (this.owner)
      await this.store.releasePoll(LEASE_KEY).catch(() => undefined);
  }

  /** One monitoring cycle; skipped while the previous one still runs. */
  async tick(now = Date.now()): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const owner = await this.store.claimPoll(
        LEASE_KEY,
        MONITOR_INTERVAL_MS * 5,
      );
      if (!owner) {
        this.owner = false;
        return;
      }
      if (!this.owner) {
        this.owner = true;
        await this.restoreStates();
      }
      if (now - this.configLoadedAt >= CONFIG_REFRESH_MS)
        await this.loadConfig(now);
      for (const [projectId, project] of this.projects)
        await this.monitor(projectId, project, now);
      if (now - this.retentionAt >= RETENTION_INTERVAL_MS)
        await this.applyRetention(now);
    } catch (error) {
      this.logger.warn(`Monitoring cycle failed: ${(error as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  /** Forces the next cycle to reload alarm and history settings (after an edit). */
  invalidate(): void {
    this.configLoadedAt = 0;
  }

  private async restoreStates(): Promise<void> {
    this.states.clear();
    const open = await this.prisma.alarmEvent.findMany({
      where: { clearedAt: null },
      select: { id: true, alarmId: true },
    });
    for (const event of open)
      this.states.set(event.alarmId, { active: true, eventId: event.id });
  }

  async loadConfig(now = Date.now()): Promise<void> {
    const [alarms, historized] = await Promise.all([
      this.prisma.tagAlarm.findMany({
        where: { enabled: true, project: { status: 'RUNNING' } },
        select: {
          id: true,
          projectId: true,
          tagId: true,
          kind: true,
          limit: true,
          limitText: true,
          deadband: true,
          delayMs: true,
          priority: true,
          message: true,
        },
      }),
      this.prisma.tag.findMany({
        where: { historyEnabled: true, project: { status: 'RUNNING' } },
        select: { id: true, projectId: true, historyDeadband: true },
      }),
    ]);
    const projects = new Map<string, MonitoredProject>();
    const project = (id: string) => {
      let item = projects.get(id);
      if (!item) {
        item = { alarms: [], history: new Map(), tagIds: [] };
        projects.set(id, item);
      }
      return item;
    };
    for (const alarm of alarms) project(alarm.projectId).alarms.push(alarm);
    for (const tag of historized)
      project(tag.projectId).history.set(tag.id, tag.historyDeadband);
    for (const item of projects.values())
      item.tagIds = [
        ...new Set([
          ...item.alarms.map((alarm) => alarm.tagId),
          ...item.history.keys(),
        ]),
      ];
    // Alarms of stopped projects or removed definitions: close their open events.
    const monitored = new Set(alarms.map((alarm) => alarm.id));
    const stale = [...this.states.entries()].filter(
      ([id, state]) => state.active && !monitored.has(id),
    );
    if (stale.length) {
      await this.prisma.alarmEvent.updateMany({
        where: { alarmId: { in: stale.map(([id]) => id) }, clearedAt: null },
        data: { clearedAt: new Date(now) },
      });
      for (const [id] of stale) this.states.delete(id);
    }
    this.projects = projects;
    this.configLoadedAt = now;
  }

  private async monitor(
    projectId: string,
    project: MonitoredProject,
    now: number,
  ): Promise<void> {
    if (!project.tagIds.length) return;
    const response = await this.values.read(projectId, {
      tagIds: project.tagIds,
      mode: 'live',
      consumer: 'runtime',
    });
    const at = new Date(now);

    for (const alarm of project.alarms) {
      const current = this.states.get(alarm.id) ?? { active: false };
      const { action, state } = evaluateAlarm(
        alarm,
        current,
        response.values[alarm.tagId],
        now,
      );
      if (action === 'raise') {
        const event = await this.prisma.alarmEvent.create({
          data: {
            projectId,
            alarmId: alarm.id,
            tagId: alarm.tagId,
            priority: alarm.priority,
            message: alarm.message,
            value: (response.values[alarm.tagId]?.value ??
              null) as Prisma.InputJsonValue,
            raisedAt: at,
          },
          select: { id: true },
        });
        this.states.set(alarm.id, { ...state, eventId: event.id });
      } else if (action === 'clear') {
        await this.prisma.alarmEvent.updateMany({
          where: { alarmId: alarm.id, clearedAt: null },
          data: { clearedAt: at },
        });
        this.states.set(alarm.id, state);
      } else {
        this.states.set(alarm.id, { ...state, eventId: current.eventId });
      }
    }

    const samples: Prisma.TagSampleCreateManyInput[] = [];
    for (const [tagId, deadband] of project.history) {
      const reading = response.values[tagId];
      if (!reading) continue;
      const last = this.lastSamples.get(tagId);
      if (
        !shouldStoreSample(last, reading, deadband, now, {
          minIntervalMs: SAMPLE_MIN_INTERVAL_MS,
          heartbeatMs: SAMPLE_HEARTBEAT_MS,
        })
      )
        continue;
      this.lastSamples.set(tagId, {
        value: reading.value,
        quality: reading.quality,
        at: now,
      });
      samples.push({
        tagId,
        ts: at,
        quality: reading.quality.slice(0, 50),
        ...sampleParts(reading.value),
      });
    }
    if (samples.length)
      await this.prisma.tagSample.createMany({
        data: samples,
        skipDuplicates: true,
      });
  }

  private async applyRetention(now: number): Promise<void> {
    this.retentionAt = now;
    const days = (key: string, fallback: number) =>
      new Date(
        now - (this.config?.get<number>(key) ?? fallback) * 24 * 3600_000,
      );
    await this.prisma.tagSample.deleteMany({
      where: { ts: { lt: days('HISTORY_RETENTION_DAYS', 90) } },
    });
    await this.prisma.alarmEvent.deleteMany({
      where: {
        raisedAt: { lt: days('ALARM_RETENTION_DAYS', 365) },
        clearedAt: { not: null },
      },
    });
    await this.prisma.auditLog.deleteMany({
      where: { createdAt: { lt: days('AUDIT_RETENTION_DAYS', 365) } },
    });
  }
}
