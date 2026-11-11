import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { rm } from 'node:fs/promises';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../../database/prisma.service';
import { ReleaseStorage } from './release-storage';

/** Build states whose job may still be writing files or be picked up by the worker. */
const PENDING_STATUSES = ['QUEUED', 'BUILDING'];

/**
 * Deletes a release (publication row) and its build folder. The active release
 * can never be deleted, and neither can a release whose build is still running.
 * The row is removed inside a transaction holding the project's advisory lock,
 * the same lock activation takes, so a concurrent rollback cannot point at it.
 */
@Injectable()
export class ReleaseDeleteService {
  private readonly logger = new Logger(ReleaseDeleteService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ReleaseStorage,
    @Optional() private readonly audit?: AuditService,
  ) {}

  async remove(projectId: string, releaseId: string) {
    const removed = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${projectId}))`;
      const release = await tx.projectPublication.findFirst({
        where: { id: releaseId, projectId },
        select: { id: true, version: true, status: true },
      });
      if (!release) throw new NotFoundException('Release not found');
      const project = await tx.project.findUnique({
        where: { id: projectId },
        select: { activePublicationId: true },
      });
      if (project?.activePublicationId === release.id)
        throw new ConflictException({
          message: `Version ${release.version} is live; activate another release before deleting it`,
          code: 'RELEASE_ACTIVE',
        });
      if (PENDING_STATUSES.includes(release.status))
        throw new ConflictException({
          message: `Version ${release.version} is still building (${release.status}); try again when it is finished`,
          code: 'RELEASE_BUSY',
        });
      await tx.projectPublication.delete({ where: { id: release.id } });
      return release;
    });

    // The row is gone at this point; a failed folder cleanup only leaves files behind.
    try {
      await rm(this.storage.releaseDir(projectId, removed.id), {
        recursive: true,
        force: true,
      });
    } catch (error) {
      this.logger.warn(
        `Release ${removed.id} row deleted but its folder could not be removed: ${this.storage.sanitize(String(error))}`,
      );
    }
    this.audit?.log({
      action: 'release.delete',
      projectId,
      target: removed.id,
      detail: { version: removed.version },
    });
    return { id: removed.id, version: removed.version, deleted: true };
  }
}
