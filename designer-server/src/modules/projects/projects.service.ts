import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { redactDatasourceConfig } from '../../common/security/datasource-config';
import { PrismaService } from '../../database/prisma.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { ProjectImagesService } from './project-images.service';

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projectImages: ProjectImagesService,
  ) {}

  async findAll(user: AuthUser) {
    const projects = await this.prisma.project.findMany({
      where:
        user.role === Role.ADMIN
          ? {}
          : { members: { some: { userId: user.id } } },
      include: this.projectInclude(),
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
            screenWidth: dto.screenWidth,
            screenHeight: dto.screenHeight,
            ownerId: user.id,
          },
        });
        await tx.projectLanguage.createMany({
          data: [
            {
              projectId: created.id,
              locale: 'vi',
              displayName: 'Tiếng Việt',
              isDefault: true,
            },
            {
              projectId: created.id,
              locale: 'en',
              displayName: 'English',
              isDefault: false,
            },
            {
              projectId: created.id,
              locale: 'zh-TW',
              displayName: '繁體中文',
              isDefault: false,
            },
            {
              projectId: created.id,
              locale: 'zh-CN',
              displayName: '简体中文',
              isDefault: false,
            },
          ],
        });
        await tx.projectMember.create({
          data: {
            projectId: created.id,
            userId: user.id,
            permission: 'ADMIN',
          },
        });
        await tx.screen.create({
          data: {
            projectId: created.id,
            name: 'Main',
            type: 'PAGE',
            width: created.screenWidth,
            height: created.screenHeight,
            isStartup: true,
            background: '#ffffff',
            config: { showInNavigation: true },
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
      include: this.projectInclude(),
    });
    return this.toResponse(project, user);
  }

  async update(id: string, dto: UpdateProjectDto, user: AuthUser) {
    try {
      const previousThumbnailUrl =
        dto.thumbnailUrl === undefined
          ? null
          : (
              await this.prisma.project.findUniqueOrThrow({
                where: { id },
                select: { thumbnailUrl: true },
              })
            ).thumbnailUrl;
      await this.prisma.$transaction(async (tx) => {
        await tx.project.update({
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
            screenWidth: dto.screenWidth,
            screenHeight: dto.screenHeight,
          },
        });
        if (dto.screenWidth !== undefined || dto.screenHeight !== undefined) {
          const project = await tx.project.findUniqueOrThrow({
            where: { id },
            select: { screenWidth: true, screenHeight: true },
          });
          await tx.screen.updateMany({
            where: { projectId: id },
            data: { width: project.screenWidth, height: project.screenHeight },
          });
        }
      });
      if (
        previousThumbnailUrl &&
        previousThumbnailUrl !== this.normalizeOptional(dto.thumbnailUrl)
      ) {
        await this.projectImages.remove(previousThumbnailUrl, id);
      }
      return this.findOne(id, user);
    } catch (error) {
      this.throwKnownConflict(error);
      throw error;
    }
  }

  async publish(id: string, user: AuthUser) {
    await this.prisma.$transaction(async (tx) => {
      const project = await tx.project.findUniqueOrThrow({
        where: { id },
        include: {
          screens: {
            include: {
              widgets: {
                include: {
                  definition: {
                    select: {
                      type: true,
                      name: true,
                      category: true,
                      icon: true,
                    },
                  },
                  bindings: true,
                  actions: true,
                },
                orderBy: [{ zIndex: 'asc' }, { createdAt: 'asc' }],
              },
            },
            orderBy: [{ isStartup: 'desc' }, { createdAt: 'asc' }],
          },
          languages: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] },
          codeAssets: { orderBy: { createdAt: 'asc' } },
        },
      });
      const startupScreen = project.screens.find((screen) => screen.isStartup);
      if (!startupScreen) {
        throw new BadRequestException(
          'Project must have a startup screen before publishing',
        );
      }
      const translations = await tx.widgetTranslation.findMany({
        where: { projectId: id },
      });
      const latest = await tx.projectPublication.findFirst({
        where: { projectId: id },
        orderBy: { sequence: 'desc' },
        select: { sequence: true },
      });
      const sequence = (latest?.sequence ?? 0) + 1;
      const version = `1.0.${sequence - 1}`;
      const publishedAt = new Date();
      const snapshot = JSON.parse(
        JSON.stringify({
          project: {
            id: project.id,
            name: project.name,
            screenWidth: project.screenWidth,
            screenHeight: project.screenHeight,
            defaultScreenId: startupScreen.id,
          },
          screens: project.screens.map(({ widgets, ...screen }) => screen),
          widgetsByScreen: Object.fromEntries(
            project.screens.map((screen) => [screen.id, screen.widgets]),
          ),
          languages: project.languages,
          translations,
          codeAssets: project.codeAssets,
        }),
      ) as Prisma.InputJsonValue;
      await tx.projectPublication.create({
        data: {
          projectId: id,
          sequence,
          version,
          snapshot,
          createdAt: publishedAt,
        },
      });
      await tx.project.update({ where: { id }, data: { publishedAt } });
    });
    return this.findOne(id, user);
  }

  async latestPublication(id: string) {
    const publication = await this.prisma.projectPublication.findFirst({
      where: { projectId: id },
      orderBy: { sequence: 'desc' },
    });
    if (!publication)
      throw new BadRequestException('Project has not been published');
    return publication;
  }

  async updateThumbnail(
    id: string,
    image: Express.Multer.File | undefined,
    user: AuthUser,
  ) {
    if (!image) throw new BadRequestException('Image file is required');

    const project = await this.prisma.project.findUniqueOrThrow({
      where: { id },
      select: { thumbnailUrl: true },
    });
    const thumbnailUrl = await this.projectImages.save(id, image.buffer);

    try {
      await this.prisma.project.update({
        where: { id },
        data: { thumbnailUrl },
      });
    } catch (error) {
      await this.projectImages.remove(thumbnailUrl, id);
      throw error;
    }

    await this.projectImages.remove(project.thumbnailUrl, id);
    return this.findOne(id, user);
  }

  async remove(id: string) {
    const deleted = await this.prisma.$transaction(async (tx) => {
      const ownedGateways = await tx.gateway.findMany({
        where: { projectId: id },
        include: {
          datasources: {
            include: {
              projectLinks: { where: { projectId: { not: id } }, take: 1 },
            },
          },
        },
      });

      for (const gateway of ownedGateways) {
        const sharedDatasources = gateway.datasources.filter(
          (datasource) => datasource.projectLinks.length > 0,
        );
        if (!sharedDatasources.length) continue;
        const targetProjectId = sharedDatasources[0].projectLinks[0].projectId;
        const preservationGateway = await tx.gateway.create({
          data: {
            projectId: targetProjectId,
            name: `${gateway.name} (shared)`,
            baseUrl: gateway.baseUrl,
            description: gateway.description,
            status: gateway.status,
            config: gateway.config as Prisma.InputJsonValue,
          },
        });
        await tx.datasource.updateMany({
          where: { id: { in: sharedDatasources.map(({ id }) => id) } },
          data: { gatewayId: preservationGateway.id },
        });
      }

      return tx.project.delete({ where: { id } });
    });
    await this.projectImages.remove(deleted.thumbnailUrl, id);
    return deleted;
  }

  gateways(id: string) {
    return this.prisma.gateway.findMany({ where: { projectId: id } });
  }

  async datasources(id: string) {
    const datasources = await this.prisma.datasource.findMany({
      where: { projectLinks: { some: { projectId: id } } },
      include: {
        gateway: { select: { id: true, name: true, projectId: true } },
        _count: { select: { tags: true, projectLinks: true } },
      },
    });
    return datasources.map((datasource) => ({
      ...datasource,
      config: redactDatasourceConfig(datasource.config),
    }));
  }

  async attachDatasource(projectId: string, datasourceId: string) {
    await this.prisma.datasource.findUniqueOrThrow({
      where: { id: datasourceId },
    });
    return this.prisma.projectDatasource.upsert({
      where: { projectId_datasourceId: { projectId, datasourceId } },
      create: { projectId, datasourceId },
      update: {},
      include: { datasource: true },
    });
  }

  async detachDatasource(projectId: string, datasourceId: string) {
    await this.prisma.projectDatasource.delete({
      where: { projectId_datasourceId: { projectId, datasourceId } },
    });
    return { projectId, datasourceId };
  }

  tags(id: string) {
    return this.prisma.tag.findMany({
      where: { datasource: { projectLinks: { some: { projectId: id } } } },
    });
  }

  screens(id: string) {
    return this.prisma.screen.findMany({
      where: { projectId: id },
      orderBy: [{ isStartup: 'desc' }, { createdAt: 'asc' }],
    });
  }

  private projectInclude() {
    return {
      owner: { select: { id: true, displayName: true, username: true } },
      members: {
        select: {
          id: true,
          projectId: true,
          userId: true,
          permission: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              username: true,
              displayName: true,
              role: true,
              status: true,
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      },
      gateways: {
        select: {
          datasources: {
            select: { _count: { select: { tags: true } } },
          },
        },
      },
      datasourceLinks: {
        select: {
          datasource: { select: { _count: { select: { tags: true } } } },
        },
      },
      screens: {
        select: { id: true },
        orderBy: [{ isStartup: 'desc' }, { createdAt: 'asc' }],
        take: 1,
      },
      _count: { select: { members: true, gateways: true, screens: true } },
      publications: {
        select: { version: true },
        orderBy: { sequence: 'desc' },
        take: 1,
      },
    } satisfies Prisma.ProjectInclude;
  }

  private toResponse(
    project: Prisma.ProjectGetPayload<{
      include: ReturnType<ProjectsService['projectInclude']>;
    }>,
    user: AuthUser,
  ) {
    const {
      gateways,
      datasourceLinks,
      members,
      screens,
      publications,
      ...result
    } = project;
    const tagsCount = datasourceLinks.reduce(
      (total, link) => total + link.datasource._count.tags,
      0,
    );
    const userMembership = members.find((m) => m.userId === user.id);
    return {
      ...result,
      tagsCount,
      defaultScreenId: screens[0]?.id ?? null,
      publishedVersion: publications[0]?.version ?? null,
      accessPermission:
        user.role === Role.ADMIN || user.id === project.ownerId
          ? 'ADMIN'
          : user.role === Role.OPERATOR
            ? 'VIEW'
            : (userMembership?.permission ?? 'VIEW'),
      members,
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
