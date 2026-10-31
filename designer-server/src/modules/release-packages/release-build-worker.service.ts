import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { readdir, rm, stat } from 'node:fs/promises';
import { hostname } from 'node:os';
import { join } from 'node:path';
import { PrismaService } from '../../database/prisma.service';
import { ReleaseBuildSignal } from '../hmi/release-build-signal';
import { ReleaseBuilderService } from './release-builder.service';
import { ReleaseStorage } from './release-storage';

const LEASE_MS = 30_000;
const POLL_MS = 5_000;
const STAGING_MAX_AGE_MS = 60 * 60 * 1000;

/**
 * Background builds of releases, backed by the release rows themselves (no
 * separate queue). Several API instances may run it: a release is claimed
 * with `FOR UPDATE SKIP LOCKED` and held by a lease that the running build
 * renews. A lease that expires (server stopped or crashed) puts the release
 * back in the queue, or marks it FAILED after RELEASE_BUILD_MAX_ATTEMPTS.
 *
 * The database transaction only covers the final status change, never the
 * build itself.
 */
@Injectable()
export class ReleaseBuildWorker
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(ReleaseBuildWorker.name);
  readonly workerId = `${hostname().slice(0, 50)}:${process.pid}:${randomUUID().slice(0, 8)}`;
  private readonly concurrency: number;
  private readonly timeoutMs: number;
  private readonly maxAttempts: number;
  private readonly enabled: boolean;
  private readonly running = new Map<string, AbortController>();
  private timer: NodeJS.Timeout | null = null;
  private unsubscribe: (() => void) | null = null;
  private ticking = false;
  private stopped = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly builder: ReleaseBuilderService,
    private readonly storage: ReleaseStorage,
    private readonly signal: ReleaseBuildSignal,
    config: ConfigService,
  ) {
    this.concurrency = config.get<number>('RELEASE_BUILD_CONCURRENCY', 1);
    this.timeoutMs = config.get<number>('RELEASE_BUILD_TIMEOUT_MS', 120_000);
    this.maxAttempts = config.get<number>('RELEASE_BUILD_MAX_ATTEMPTS', 2);
    this.enabled =
      config.get<boolean>('RELEASE_WORKER_ENABLED', true) !== false;
  }

  onApplicationBootstrap() {
    if (!this.enabled) return;
    this.unsubscribe = this.signal.subscribe(() => void this.tick());
    this.timer = setInterval(() => void this.tick(), POLL_MS);
    this.timer.unref?.();
    void this.cleanStaging();
    void this.tick();
  }

  onModuleDestroy() {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    this.unsubscribe?.();
    // Interrupted builds keep their lease until it expires, then are retried.
    for (const controller of this.running.values())
      controller.abort(new Error('Server is shutting down'));
  }

  /** Recovers expired leases and starts queued builds up to the concurrency limit. */
  async tick() {
    if (this.ticking || this.stopped) return;
    this.ticking = true;
    try {
      await this.recover();
      while (!this.stopped && this.running.size < this.concurrency) {
        const id = await this.claim();
        if (!id) break;
        const controller = new AbortController();
        this.running.set(id, controller);
        void this.run(id, controller).finally(() => {
          this.running.delete(id);
          void this.tick();
        });
      }
    } catch (error) {
      this.logger.warn(`Release worker tick failed: ${this.describe(error)}`);
    } finally {
      this.ticking = false;
    }
  }

  /** Builds whose lease expired: queued again, or FAILED after the last attempt. */
  async recover() {
    const rows = await this.prisma.$queryRaw<
      Array<{ id: string; project_id: string; status: string }>
    >`
      UPDATE "project_publications"
      SET "status" = CASE WHEN "build_attempts" >= ${this.maxAttempts} THEN 'FAILED' ELSE 'QUEUED' END,
          "build_error" = CASE WHEN "build_attempts" >= ${this.maxAttempts}
            THEN 'The build was interrupted (server stopped or restarted) and will not be retried'
            ELSE "build_error" END,
          "build_finished_at" = CASE WHEN "build_attempts" >= ${this.maxAttempts} THEN now() ELSE NULL END,
          "activate_on_ready" = CASE WHEN "build_attempts" >= ${this.maxAttempts} THEN false ELSE "activate_on_ready" END,
          "build_worker" = NULL,
          "build_lease_until" = NULL
      WHERE "status" = 'BUILDING' AND ("build_lease_until" IS NULL OR "build_lease_until" < now())
      RETURNING "id", "project_id", "status"`;
    for (const row of rows) {
      this.logger.warn(
        `Release ${row.id}: build lease expired, now ${row.status}`,
      );
      if (row.status === 'FAILED')
        await this.removeRelease(row.project_id, row.id);
    }
    return rows;
  }

  /** Atomically takes the oldest queued release. */
  async claim(): Promise<string | null> {
    const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
      UPDATE "project_publications"
      SET "status" = 'BUILDING',
          "build_started_at" = now(),
          "build_finished_at" = NULL,
          "build_lease_until" = now() + make_interval(secs => ${LEASE_MS / 1000}),
          "build_worker" = ${this.workerId},
          "build_attempts" = "build_attempts" + 1,
          "build_error" = NULL
      WHERE "id" = (
        SELECT "id" FROM "project_publications"
        WHERE "status" = 'QUEUED'
        ORDER BY "build_queued_at" ASC NULLS FIRST, "created_at" ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      )
      RETURNING "id"`;
    return rows[0]?.id ?? null;
  }

  /** Runs one claimed build with a timeout and lease renewal. Never throws. */
  async run(id: string, controller = new AbortController()) {
    const timeout = setTimeout(
      () =>
        controller.abort(
          new Error(
            `The build took longer than ${Math.round(this.timeoutMs / 1000)} s`,
          ),
        ),
      this.timeoutMs,
    );
    const renew = setInterval(() => {
      void this.prisma.projectPublication
        .updateMany({
          where: { id, status: 'BUILDING', buildWorker: this.workerId },
          data: { buildLeaseUntil: new Date(Date.now() + LEASE_MS) },
        })
        .catch(() => undefined);
    }, LEASE_MS / 3);
    try {
      const publication = await this.prisma.projectPublication.findUnique({
        where: { id },
        select: {
          id: true,
          projectId: true,
          sequence: true,
          version: true,
          format: true,
          note: true,
          createdAt: true,
          snapshot: true,
          packageData: true,
          project: {
            select: {
              code: true,
              name: true,
              screenWidth: true,
              screenHeight: true,
            },
          },
        },
      });
      if (!publication) return;
      const started = Date.now();
      const result = await this.builder.build(publication, controller.signal);
      const outcome = await this.complete(
        publication.projectId,
        id,
        publication.sequence,
        result,
      );
      this.logger.log(
        `Release ${publication.version} (${id}) ${outcome} in ${Date.now() - started} ms`,
      );
    } catch (error) {
      const reason =
        controller.signal.aborted && controller.signal.reason instanceof Error
          ? controller.signal.reason
          : error;
      await this.fail(id, reason);
    } finally {
      clearTimeout(timeout);
      clearInterval(renew);
    }
  }

  /**
   * READY + activation in one short transaction, serialized with publish and
   * rollback by the project's advisory lock. A release activates only if it
   * still should (no newer publish or rollback meanwhile) and no newer
   * release is active.
   */
  async complete(
    projectId: string,
    id: string,
    sequence: number,
    result: {
      runtimeVersion: string;
      artifactChecksum: string;
      artifactSize: number;
    },
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${projectId}))`;
      const row = await tx.projectPublication.findFirst({
        where: { id, status: 'BUILDING', buildWorker: this.workerId },
        select: { activateOnReady: true },
      });
      // The lease was lost (recovered by another instance): leave the release to it.
      if (!row) return 'lost its lease';
      await tx.projectPublication.update({
        where: { id },
        data: {
          status: 'READY',
          activateOnReady: false,
          buildFinishedAt: new Date(),
          buildLeaseUntil: null,
          buildError: null,
          runtimeVersion: result.runtimeVersion,
          artifactChecksum: result.artifactChecksum,
          artifactSize: BigInt(result.artifactSize),
        },
      });
      if (!row.activateOnReady) return 'is READY';
      const project = await tx.project.findUnique({
        where: { id: projectId },
        select: { activePublication: { select: { sequence: true } } },
      });
      if (
        project?.activePublication &&
        project.activePublication.sequence > sequence
      )
        return 'is READY (a newer release is active)';
      await tx.project.update({
        where: { id: projectId },
        data: { activePublicationId: id, publishedAt: new Date() },
      });
      return 'is READY and active';
    });
  }

  async fail(id: string, error: unknown) {
    const message = this.describe(error);
    this.logger.warn(`Release ${id} build failed: ${message}`);
    try {
      const updated = await this.prisma.projectPublication.updateMany({
        where: { id, status: 'BUILDING', buildWorker: this.workerId },
        data: {
          status: 'FAILED',
          activateOnReady: false,
          buildError: message,
          buildFinishedAt: new Date(),
          buildLeaseUntil: null,
        },
      });
      if (updated.count === 1) {
        const row = await this.prisma.projectPublication.findUnique({
          where: { id },
          select: { projectId: true },
        });
        if (row) await this.removeRelease(row.projectId, id);
      }
    } catch (dbError) {
      // The lease expires and the release is retried or failed by recover().
      this.logger.error(
        `Release ${id}: could not record the failure: ${this.describe(dbError)}`,
      );
    }
  }

  /** Removes the folder of a release that is not READY (left by an interrupted commit). */
  private async removeRelease(projectId: string, id: string) {
    await rm(this.storage.releaseDir(projectId, id), {
      recursive: true,
      force: true,
    }).catch(() => undefined);
  }

  /** Staging folders older than an hour belong to builds that died. */
  async cleanStaging() {
    try {
      const projects = await readdir(this.storage.root, {
        withFileTypes: true,
      }).catch(() => []);
      for (const project of projects) {
        if (!project.isDirectory()) continue;
        const folder = join(this.storage.root, project.name);
        for (const entry of await readdir(folder, { withFileTypes: true })) {
          if (!entry.isDirectory() || !entry.name.startsWith('.staging-'))
            continue;
          const path = join(folder, entry.name);
          if (Date.now() - (await stat(path)).mtimeMs > STAGING_MAX_AGE_MS)
            await rm(path, { recursive: true, force: true });
        }
      }
    } catch (error) {
      this.logger.warn(`Staging cleanup failed: ${this.describe(error)}`);
    }
  }

  /** Error text for the release row and logs: no stack, no server paths, bounded. */
  describe(error: unknown): string {
    const text =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
          ? error
          : 'Unknown build error';
    return this.storage.sanitize(text) || 'Unknown build error';
  }
}
