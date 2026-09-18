import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';

@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(user: AuthUser) {
    const projects = await this.prisma.project.findMany({
      where:
        user.role === Role.ADMIN
          ? {}
          : { members: { some: { userId: user.id } } },
      include: this.projectInclude(user),
      orderBy: { updatedAt: 'desc' },
    });
    return projects.map((project) => this.toResponse(project, user));
  }

  async create(dto: CreateProjectDto, user: AuthUser) {
    try {
      const project = await this.prisma.$transaction(async (tx) => {
        const created = await tx.project.create({
          data: {
            name: dto.name.trim(),
            code: this.normalizeCode(dto.code),
            description: this.normalizeOptional(dto.description),
            thumbnailUrl: this.normalizeOptional(dto.thumbnailUrl),
            status: dto.status,
            ownerId: user.id,
          },
        });
        await tx.projectMember.create({
          data: {
            projectId: created.id,
            userId: user.id,
            permission: 'ADMIN',
          },
        });
        return created;
      });
      return this.findOne(project.id, user);
    } catch (error) {
      this.throwKnownConflict(error);
      throw error;
    }
  }

  async findOne(id: string, user: AuthUser) {
    const project = await this.prisma.project.findUniqueOrThrow({
      where: { id },
      include: this.projectInclude(user),
    });
    return this.toResponse(project, user);
  }

  async update(id: string, dto: UpdateProjectDto, user: AuthUser) {
    try {
      await this.prisma.project.update({
        where: { id },
        data: {
          name: dto.name?.trim(),
          code: this.normalizeCode(dto.code),
          description:
            dto.description === undefined
              ? undefined
              : this.normalizeOptional(dto.description),
          thumbnailUrl:
            dto.thumbnailUrl === undefined
              ? undefined
              : this.normalizeOptional(dto.thumbnailUrl),
          status: dto.status,
        },
      });
      return this.findOne(id, user);
    } catch (error) {
      this.throwKnownConflict(error);
      throw error;
    }
  }

  remove(id: string) {
    return this.prisma.project.delete({ where: { id } });
  }

  gateways(id: string) {
    return this.prisma.gateway.findMany({ where: { projectId: id } });
  }

  datasources(id: string) {
    return this.prisma.datasource.findMany({
      where: { gateway: { projectId: id } },
    });
  }

  tags(id: string) {
    return this.prisma.tag.findMany({
      where: { datasource: { gateway: { projectId: id } } },
    });
  }

  screens(id: string) {
    return this.prisma.screen.findMany({ where: { projectId: id } });
  }

  private projectInclude(user: AuthUser) {
    return {
      owner: { select: { id: true, displayName: true, email: true } },
      members: {
        where: { userId: user.id },
        select: { permission: true },
      },
      gateways: {
        select: {
          datasources: {
            select: { _count: { select: { tags: true } } },
          },
        },
      },
      _count: { select: { members: true, gateways: true, screens: true } },
    } satisfies Prisma.ProjectInclude;
  }

  private toResponse(
    project: Prisma.ProjectGetPayload<{
      include: ReturnType<ProjectsService['projectInclude']>;
    }>,
    user: AuthUser,
  ) {
    const { gateways, members, ...result } = project;
    const tagsCount = gateways.reduce(
      (projectTotal, gateway) =>
        projectTotal +
        gateway.datasources.reduce(
          (gatewayTotal, datasource) => gatewayTotal + datasource._count.tags,
          0,
        ),
      0,
    );
    return {
      ...result,
      tagsCount,
      accessPermission:
        user.role === Role.ADMIN ? 'ADMIN' : (members[0]?.permission ?? 'VIEW'),
    };
  }

  private normalizeCode(code?: string) {
    return code?.trim() ? code.trim().toUpperCase() : undefined;
  }

  private normalizeOptional(value?: string) {
    return value?.trim() || null;
  }

  private throwKnownConflict(error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException('Project code already exists');
    }
  }
}
