import {
  CanActivate,
  BadRequestException,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import {
  PROJECT_ACCESS_KEY,
  ProjectAccessMetadata,
} from '../decorators/project-access.decorator';
import { ProjectPermission } from '../enums/project-permission.enum';
import { Role } from '../enums/role.enum';
import { AuthUser } from '../interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';

type AuthRequest = Request & { user: AuthUser };

@Injectable()
export class ProjectAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const metadata = this.reflector.getAllAndOverride<ProjectAccessMetadata>(
      PROJECT_ACCESS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!metadata) return true;

    const request = context.switchToHttp().getRequest<AuthRequest>();
    if (request.user.role === Role.ADMIN) return true;

    if (
      (metadata.resource === 'datasource' || metadata.resource === 'tag') &&
      !request.body?.projectId &&
      !request.params.projectId
    ) {
      const resourceId = this.uuid(this.param(request.params.id));
      if (resourceId) {
        const allowed = await this.hasSharedResourceAccess(
          metadata.resource,
          resourceId,
          request.user,
          metadata.permission,
        );
        if (!allowed)
          throw new ForbiddenException('Insufficient project permission');
        return true;
      }
    }

    const projectId = await this.resolveProjectId(request, metadata.resource);
    if (!projectId) throw new NotFoundException('Project resource not found');

    const membership = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: request.user.id } },
      select: { permission: true },
    });
    const effectivePermission =
      request.user.role === Role.OPERATOR ? 'VIEW' : membership?.permission;
    if (
      !effectivePermission ||
      !this.allows(effectivePermission, metadata.permission)
    ) {
      throw new ForbiddenException('Insufficient project permission');
    }
    return true;
  }

  private allows(actual: string, required: ProjectPermission): boolean {
    const rank = { VIEW: 1, EDIT: 2, ADMIN: 3 } as const;
    return (rank[actual as keyof typeof rank] ?? 0) >= rank[required];
  }

  private async hasSharedResourceAccess(
    resource: 'datasource' | 'tag',
    id: string,
    user: AuthUser,
    required: ProjectPermission,
  ) {
    const datasourceId =
      resource === 'datasource'
        ? id
        : (
            await this.prisma.tag.findUnique({
              where: { id },
              select: { datasourceId: true },
            })
          )?.datasourceId;
    if (!datasourceId) return false;
    const links = await this.prisma.projectDatasource.findMany({
      where: { datasourceId },
      select: {
        project: {
          select: {
            members: {
              where: { userId: user.id },
              select: { permission: true },
            },
          },
        },
      },
    });
    return links.some(({ project }) => {
      const permission =
        user.role === Role.OPERATOR
          ? ProjectPermission.VIEW
          : project.members[0]?.permission;
      return Boolean(permission && this.allows(permission, required));
    });
  }

  private async resolveProjectId(
    request: AuthRequest,
    resource: ProjectAccessMetadata['resource'],
  ): Promise<string | null> {
    const body = request.body as Record<string, unknown> | undefined;
    const routeId = this.uuid(this.param(request.params.id));
    const rawProjectId =
      this.param(request.params.projectId) ?? body?.projectId;
    const explicitProjectId = rawProjectId
      ? this.uuid(String(rawProjectId))
      : undefined;
    if (resource === 'project')
      return String(explicitProjectId ?? routeId ?? '');
    if (resource === 'projectMember') {
      if (explicitProjectId) return String(explicitProjectId);
      const row = await this.prisma.projectMember.findUnique({
        where: { id: routeId },
      });
      return row?.projectId ?? null;
    }
    if (resource === 'gateway') {
      if (explicitProjectId) return String(explicitProjectId);
      return (
        (await this.prisma.gateway.findUnique({ where: { id: routeId } }))
          ?.projectId ?? null
      );
    }
    if (resource === 'datasource') {
      if (explicitProjectId) return String(explicitProjectId);
      return (
        (
          await this.prisma.datasource.findUnique({
            where: { id: routeId },
            select: { gateway: { select: { projectId: true } } },
          })
        )?.gateway.projectId ?? null
      );
    }
    if (resource === 'tag') {
      if (explicitProjectId) return String(explicitProjectId);
      return (
        (
          await this.prisma.tag.findUnique({
            where: { id: routeId },
            select: {
              datasource: {
                select: { gateway: { select: { projectId: true } } },
              },
            },
          })
        )?.datasource.gateway.projectId ?? null
      );
    }
    if (resource === 'screen') {
      if (explicitProjectId) return String(explicitProjectId);
      return (
        (await this.prisma.screen.findUnique({ where: { id: routeId } }))
          ?.projectId ?? null
      );
    }
    if (resource === 'widget') {
      const widgetId = routeId || this.uuid(String(body?.widgetId ?? ''));
      const row = widgetId
        ? await this.prisma.widget.findUnique({
            where: { id: widgetId },
            select: { screen: { select: { projectId: true } } },
          })
        : null;
      if (row) return row.screen.projectId;
      const screenId = body?.screenId
        ? this.uuid(String(body.screenId))
        : undefined;
      return screenId
        ? ((
            await this.prisma.screen.findUnique({
              where: { id: String(screenId) },
            })
          )?.projectId ?? null)
        : null;
    }
    const row = routeId
      ? resource === 'widgetBinding'
        ? await this.prisma.widgetBinding.findUnique({
            where: { id: routeId },
            select: {
              widget: { select: { screen: { select: { projectId: true } } } },
            },
          })
        : await this.prisma.widgetAction.findUnique({
            where: { id: routeId },
            select: {
              widget: { select: { screen: { select: { projectId: true } } } },
            },
          })
      : null;
    if (row) return row.widget.screen.projectId;
    const widgetId = body?.widgetId
      ? this.uuid(String(body.widgetId))
      : undefined;
    return widgetId
      ? ((
          await this.prisma.widget.findUnique({
            where: { id: String(widgetId) },
            select: { screen: { select: { projectId: true } } },
          })
        )?.screen.projectId ?? null)
      : null;
  }

  private param(value: string | string[] | undefined): string | undefined {
    return Array.isArray(value) ? value[0] : value;
  }

  private uuid(value: string | undefined): string | undefined {
    if (!value) return undefined;
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        value,
      )
    ) {
      throw new BadRequestException('Invalid UUID');
    }
    return value;
  }
}
