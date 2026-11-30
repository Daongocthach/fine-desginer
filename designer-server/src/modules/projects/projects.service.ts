import {
  BadRequestException,
  ConflictException,
  Injectable,
  Optional,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { Prisma, Role } from '@prisma/client';
import {
  effectiveProjectPermission,
  isReadOnlyAccount,
} from '../../common/guards/project-access.guard';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { DatasourcesService } from '../datasources/datasources.service';
import { RuntimeStoreService } from '../runtime-store/runtime-store.service';
import { StartupScriptsService } from '../startup-scripts/startup-scripts.service';
import { CreateProjectDto } from './dto/create-project.dto';
import {
  ProjectTagPageQueryDto,
  ProjectTagSearchQueryDto,
} from './dto/project-tag-list.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import {
  isProjectFaviconUrl,
  ProjectImagesService,
} from './project-images.service';
import { normalizeHmiTheme, normalizeWidgetStyles } from './project-design';
import { STARTER_GLOSSARY } from './project-starter-glossary';
import { TAG_LIST_ORDER, tagListWhere } from './tag-list-query';

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projectImages: ProjectImagesService,
    @Optional() private readonly datasources?: DatasourcesService,
    @Optional() private readonly audit?: AuditService,
    @Optional() private readonly runtimeStore?: RuntimeStoreService,
    @Optional() private readonly startupScripts?: StartupScriptsService,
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
            screenTheme: dto.screenTheme,
            screenBackground: this.normalizeOptional(dto.screenBackground),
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
        await tx.projectGlossaryTerm.createMany({
          data: STARTER_GLOSSARY.map((term, sortOrder) => ({
            projectId: created.id,
            key: term.key,
            texts: term.texts,
            sortOrder,
          })),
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
            config: {},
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
    const runtimeFaviconUrl =
      dto.runtimeFaviconUrl === undefined
        ? undefined
        : this.normalizeOptional(dto.runtimeFaviconUrl);
    if (runtimeFaviconUrl && !isProjectFaviconUrl(id, runtimeFaviconUrl))
      throw new BadRequestException(
        'The favicon must be uploaded to this project first',
      );
    try {
      const previousStatus = dto.status
        ? (
            await this.prisma.project.findUniqueOrThrow({
              where: { id },
              select: { status: true },
            })
          ).status
        : undefined;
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
            screenTheme: dto.screenTheme,
            screenBackground:
              dto.screenBackground === undefined
                ? undefined
                : this.normalizeOptional(dto.screenBackground),
            runtimeFaviconUrl,
            hmiTheme:
              dto.hmiTheme === undefined
                ? undefined
                : ((normalizeHmiTheme(
                    dto.hmiTheme,
                  ) as Prisma.InputJsonValue | null) ?? Prisma.DbNull),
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
      // Starting the project runs its startup script; stopping it stops a run in progress.
      if (dto.status && dto.status !== previousStatus)
        this.startupScripts?.statusChanged(id, dto.status);
      if (dto.status)
        this.audit?.log({
          action: 'project.status',
          projectId: id,
          userId: user.id,
          actor: user.username,
          target: id,
          detail: { status: dto.status },
        });
      return this.findOne(id, user);
    } catch (error) {
      this.throwKnownConflict(error);
      throw error;
    }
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

  /** Stores a runtime favicon; the project uses it once saved with PATCH. */
  async uploadFavicon(id: string, image: Express.Multer.File | undefined) {
    if (!image) throw new BadRequestException('Image file is required');
    return { url: await this.projectImages.saveFavicon(id, image.buffer) };
  }

  /**
   * The project's connections, tags and bindings cascade in the database and
   * its runtime SQLite directory is removed after commit; OPC UA sessions and
   * cached values are released afterwards.
   */
  /** Replaces the project's named widget styles (designers with EDIT access). */
  async updateWidgetStyles(id: string, styles: unknown[], user: AuthUser) {
    await this.prisma.project.update({
      where: { id },
      data: {
        widgetStyles: normalizeWidgetStyles(
          styles,
        ) as unknown as Prisma.InputJsonValue,
      },
    });
    return this.findOne(id, user);
  }

  async remove(id: string) {
    const connections = await this.prisma.datasource.findMany({
      where: { projectId: id },
      select: { id: true, config: true },
    });
    const deleted = await this.prisma.$transaction(async (tx) => {
      const project = await tx.project.delete({ where: { id } });
      return project;
    });
    await this.runtimeStore?.drop(id);
    this.startupScripts?.stop(id);
    await this.projectImages.remove(deleted.thumbnailUrl, id);
    await this.datasources?.releaseConnections(connections, id);
    return deleted;
  }

  tags(id: string) {
    return this.prisma.tag.findMany({ where: { projectId: id } });
  }

  /**
   * Tag counts per connection for the tag manager: the list is laid out from
   * these counts and each connection's rows are then loaded page by page.
   */
  async tagSummary(id: string, query: ProjectTagSearchQueryDto) {
    const where = tagListWhere(id, query.q);
    const [counts, total] = await Promise.all([
      this.prisma.tag.groupBy({
        by: ['datasourceId'],
        where,
        _count: { _all: true },
      }),
      query.q
        ? this.prisma.tag.count({ where: { projectId: id } })
        : Promise.resolve(undefined),
    ]);
    const datasources = counts.length
      ? await this.prisma.datasource.findMany({
          where: {
            projectId: id,
            id: { in: counts.map((count) => count.datasourceId) },
          },
          select: { id: true, name: true },
        })
      : [];
    const names = new Map(datasources.map((item) => [item.id, item.name]));
    const groups = counts
      .map((count) => ({
        datasourceId: count.datasourceId,
        name: names.get(count.datasourceId) ?? '',
        count: count._count._all,
      }))
      .sort(
        (left, right) =>
          left.name.localeCompare(right.name) ||
          left.datasourceId.localeCompare(right.datasourceId),
      );
    const matched = groups.reduce((sum, group) => sum + group.count, 0);
    return { total: total ?? matched, matched, groups };
  }

  /** One page of tags (list columns only), ordered by name. */
  async tagPage(id: string, query: ProjectTagPageQueryDto) {
    const where = tagListWhere(id, query.q, query.datasourceId);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.tag.findMany({
        where,
        select: {
          id: true,
          datasourceId: true,
          externalId: true,
          name: true,
          address: true,
          dataType: true,
          access: true,
          unit: true,
        },
        orderBy: TAG_LIST_ORDER,
        skip: query.offset,
        take: query.limit,
      }),
      this.prisma.tag.count({ where }),
    ]);
    return { items, total, offset: query.offset, limit: query.limit };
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
          canManageMembers: true,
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
      screens: {
        select: { id: true },
        orderBy: [{ isStartup: 'desc' }, { createdAt: 'asc' }],
        take: 1,
      },
      _count: { select: { members: true, screens: true, tags: true } },
      publications: {
        select: { id: true, version: true, status: true, createdAt: true },
        orderBy: { sequence: 'desc' },
        take: 20,
      },
      activePublication: { select: { version: true } },
    } satisfies Prisma.ProjectInclude;
  }

  private toResponse(
    project: Prisma.ProjectGetPayload<{
      include: ReturnType<ProjectsService['projectInclude']>;
    }>,
    user: AuthUser,
  ) {
    const { members, screens, publications, activePublication, ...result } =
      project;
    const tagsCount = project._count.tags;
    const userMembership = members.find((m) => m.userId === user.id);
    return {
      ...result,
      tagsCount,
      defaultScreenId: screens[0]?.id ?? null,
      // Version runtime serves: the activated release, else the latest servable one.
      publishedVersion:
        activePublication?.version ??
        publications.find((release) =>
          ['READY', 'LEGACY'].includes(release.status),
        )?.version ??
        null,
      latestVersion: publications[0]?.version ?? null,
      /** Latest release with its build status (QUEUED/BUILDING while a publish is in progress). */
      latestRelease: publications[0] ?? null,
      // Same rule as ProjectAccessGuard: membership capped for read-only accounts.
      accessPermission:
        user.role === Role.ADMIN
          ? 'ADMIN'
          : (effectiveProjectPermission(user, userMembership?.permission) ??
            'VIEW'),
      /** Whether the signed-in user may add members to this project. */
      canManageMembers:
        user.role === Role.ADMIN ||
        (!isReadOnlyAccount(user) &&
          (userMembership?.permission === 'ADMIN' ||
            Boolean(userMembership?.canManageMembers))),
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
