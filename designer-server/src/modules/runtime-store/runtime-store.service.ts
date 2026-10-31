import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { dropRuntimeSchema, migrateRuntimeSchema } from './runtime-schema';

/**
 * Lifecycle of the per-project runtime schemas (`proj_<id>`): created with the
 * project, migrated at startup, dropped with the project. The designer
 * database never stores runtime accounts.
 */
@Injectable()
export class RuntimeStoreService implements OnApplicationBootstrap {
  private readonly logger = new Logger(RuntimeStoreService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Brings every project schema to the latest version; one failing project does not stop the others. */
  async onApplicationBootstrap(): Promise<void> {
    let projects: Array<{ id: string }>;
    try {
      projects = await this.prisma.project.findMany({ select: { id: true } });
    } catch (error) {
      // Not fatal: schemas are also ensured when a project is created or imported.
      this.logger.error(
        `Runtime schemas were not migrated: ${error instanceof Error ? error.message : String(error)}`,
      );
      return;
    }
    let failed = 0;
    for (const project of projects) {
      try {
        await this.ensure(project.id);
      } catch (error) {
        failed += 1;
        this.logger.error(
          `Runtime schema of project ${project.id} could not be migrated: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    if (failed)
      this.logger.warn(
        `${failed}/${projects.length} runtime schemas are not up to date`,
      );
  }

  /** Creates or migrates the project schema, in `tx` when given (project creation, import). */
  async ensure(
    projectId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    if (tx) return migrateRuntimeSchema(tx, projectId);
    await this.prisma.$transaction((client) =>
      migrateRuntimeSchema(client, projectId),
    );
  }

  async drop(projectId: string, tx?: Prisma.TransactionClient): Promise<void> {
    await dropRuntimeSchema(tx ?? this.prisma, projectId);
  }
}
