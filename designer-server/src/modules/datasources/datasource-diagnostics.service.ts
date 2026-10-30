import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { DriverConnectionStats } from './drivers/datasource-driver';
import { DatasourceDrivers } from './drivers/datasource-drivers';
import type { ReaderStats } from './drivers/reader-state';
import { TagValueCollector } from './tag-value-collector.service';

export interface DatasourceDiagnostics {
  datasourceId: string;
  name: string;
  type: string;
  /**
   * DRIVER_DISABLED: switched off on this server; UNSUPPORTED: no driver;
   * IDLE: nobody watches its tags; READING: values are being collected.
   */
  state: 'DRIVER_DISABLED' | 'UNSUPPORTED' | 'IDLE' | 'READING';
  tagCount: number;
  /** Collector side: what is watched and how reading goes. */
  reader: ReaderStats | null;
  /** Client side: the pooled connection to the device or broker. */
  connection: DriverConnectionStats | null;
}

/**
 * Health of every connection of a project, from what the server already
 * knows: no device is contacted, so the view can be refreshed freely.
 */
@Injectable()
export class DatasourceDiagnosticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly drivers: DatasourceDrivers,
    private readonly collector: TagValueCollector,
  ) {}

  async project(projectId: string): Promise<{
    checkedAt: string;
    datasources: DatasourceDiagnostics[];
  }> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    });
    if (!project) throw new NotFoundException('Project not found');
    const rows = await this.prisma.datasource.findMany({
      where: { projectId },
      select: {
        id: true,
        name: true,
        type: true,
        config: true,
        _count: { select: { tags: true } },
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    const readers = this.collector.readerStats(rows.map((row) => row.id));
    return {
      checkedAt: new Date().toISOString(),
      datasources: rows.map((row) => {
        const type = row.type.trim().toUpperCase();
        const driver = this.drivers.for(type);
        const reader = readers.get(row.id) ?? null;
        return {
          datasourceId: row.id,
          name: row.name,
          type,
          state: this.drivers.isDisabled(type)
            ? 'DRIVER_DISABLED'
            : !driver
              ? 'UNSUPPORTED'
              : reader
                ? 'READING'
                : 'IDLE',
          tagCount: row._count.tags,
          reader,
          connection: driver?.stats?.(type, row.config) ?? null,
        };
      }),
    };
  }
}
