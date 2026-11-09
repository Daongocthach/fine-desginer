import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';

export interface RuntimePortConfigResponse {
  runtimePort: number | null;
  first: number | null;
  last: number | null;
}

@Injectable()
export class RuntimePortService {
  private readonly logger = new Logger(RuntimePortService.name);
  readonly first: number | null;
  readonly last: number | null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    const rawFirst = this.config.get<number | undefined>('RUNTIME_PORT_FIRST');
    const rawLast = this.config.get<number | undefined>('RUNTIME_PORT_LAST');
    this.first = typeof rawFirst === 'number' ? rawFirst : null;
    this.last = typeof rawLast === 'number' ? rawLast : null;
  }

  isEnabled(): boolean {
    return this.first !== null && this.last !== null;
  }

  async get(projectId: string): Promise<RuntimePortConfigResponse> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { runtimePort: true },
    });
    if (!project) throw new NotFoundException('Project not found');

    return {
      runtimePort: project.runtimePort,
      first: this.first,
      last: this.last,
    };
  }

  async set(
    projectId: string,
    port: number | null,
  ): Promise<RuntimePortConfigResponse> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, runtimePort: true },
    });
    if (!project) throw new NotFoundException('Project not found');

    if (port === null) {
      await this.prisma.project.update({
        where: { id: projectId },
        data: { runtimePort: null },
      });
      return {
        runtimePort: null,
        first: this.first,
        last: this.last,
      };
    }

    if (!this.isEnabled()) {
      throw new BadRequestException('Tính năng cổng runtime chưa được bật');
    }

    if (port < this.first! || port > this.last!) {
      throw new BadRequestException(
        `Cổng phải nằm trong dải ${this.first}–${this.last}`,
      );
    }

    const conflict = await this.prisma.project.findFirst({
      where: {
        runtimePort: port,
        id: { not: projectId },
      },
      select: { id: true, name: true },
    });
    if (conflict) {
      throw new ConflictException(
        `Cổng ${port} đang được sử dụng bởi dự án "${conflict.name}"`,
      );
    }

    try {
      const updated = await this.prisma.project.update({
        where: { id: projectId },
        data: { runtimePort: port },
        select: { runtimePort: true },
      });
      return {
        runtimePort: updated.runtimePort,
        first: this.first,
        last: this.last,
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const other = await this.prisma.project.findFirst({
          where: { runtimePort: port },
          select: { name: true },
        });
        throw new ConflictException(
          `Cổng ${port} đang được sử dụng bởi dự án "${other?.name ?? 'khác'}"`,
        );
      }
      throw error;
    }
  }

  async allocate(projectId: string): Promise<number | null> {
    if (!this.isEnabled()) return null;

    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { runtimePort: true },
    });
    if (!project || project.runtimePort !== null) {
      return project?.runtimePort ?? null;
    }

    const assigned = await this.prisma.project.findMany({
      where: { runtimePort: { not: null } },
      select: { runtimePort: true },
    });
    const usedPorts = new Set(assigned.map((p) => p.runtimePort as number));

    for (let port = this.first!; port <= this.last!; port++) {
      if (usedPorts.has(port)) continue;

      try {
        const updated = await this.prisma.project.update({
          where: { id: projectId },
          data: { runtimePort: port },
          select: { runtimePort: true },
        });
        return updated.runtimePort;
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          usedPorts.add(port);
          continue;
        }
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2025'
        ) {
          const current = await this.prisma.project.findUnique({
            where: { id: projectId },
            select: { runtimePort: true },
          });
          return current?.runtimePort ?? null;
        }
        throw error;
      }
    }

    this.logger.warn(
      `Hết cổng runtime trong dải ${this.first}–${this.last} khi publish dự án ${projectId}`,
    );
    return null;
  }

  async findProjectByPort(port: number) {
    return this.prisma.project.findUnique({
      where: { runtimePort: port },
      select: { id: true, name: true, runtimePort: true },
    });
  }
}
