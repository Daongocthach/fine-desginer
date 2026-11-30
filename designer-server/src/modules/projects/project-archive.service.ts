import { Injectable, Optional } from '@nestjs/common';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';

/**
 * Archiving only files a project under the Archive tab of the project list:
 * it keeps running, publishing and opening exactly as before.
 */
@Injectable()
export class ProjectArchiveService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  async archive(id: string, user: AuthUser) {
    const project = await this.prisma.project.findUniqueOrThrow({
      where: { id },
      select: { archivedAt: true },
    });
    if (project.archivedAt) return;
    await this.prisma.project.update({
      where: { id },
      data: { archivedAt: new Date() },
    });
    this.log('project.archive', id, user);
  }

  async restore(id: string, user: AuthUser) {
    const project = await this.prisma.project.findUniqueOrThrow({
      where: { id },
      select: { archivedAt: true },
    });
    if (!project.archivedAt) return;
    await this.prisma.project.update({
      where: { id },
      data: { archivedAt: null },
    });
    this.log('project.restore', id, user);
  }

  private log(action: string, id: string, user: AuthUser) {
    this.audit?.log({
      action,
      projectId: id,
      userId: user.id,
      actor: user.username,
      target: id,
    });
  }
}
