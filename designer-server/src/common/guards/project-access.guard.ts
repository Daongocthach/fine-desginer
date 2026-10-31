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

/** `projectId` is set once the guard resolved the project the route addresses. */
type AuthRequest = Request & { user: AuthUser; projectId?: string };

const PERMISSION_RANK = { VIEW: 1, EDIT: 2, ADMIN: 3 } as const;

/** System permission that lets an account change projects in the Designer. */
export const DESIGNER_ACCESS = 'designer.access';

type ProjectAccountUser = Pick<AuthUser, 'role' | 'permissions'>;

/**
 * Accounts that only read projects whatever their membership: OPERATOR and
 * VIEWER, and any role without `designer.access`. System ADMINs never are.
 */
export function isReadOnlyAccount(user: ProjectAccountUser): boolean {
  if (user.role === Role.ADMIN) return false;
  return (
    user.role === Role.OPERATOR ||
    user.role === Role.VIEWER ||
    !(user.permissions ?? []).includes(DESIGNER_ACCESS)
  );
}

/** Membership permission capped to VIEW for read-only accounts. */
export function effectiveProjectPermission(
  user: ProjectAccountUser,
  permission: string | undefined,
): ProjectPermission | undefined {
  if (!(permission && permission in PERMISSION_RANK)) return undefined;
  return isReadOnlyAccount(user)
    ? ProjectPermission.VIEW
    : (permission as ProjectPermission);
}

/**
 * Whether a project member holds `required`. Read-only accounts still need
 * project membership. Admin bypass is left to the caller.
 */
export function memberPermissionAllows(
  user: ProjectAccountUser,
  permission: string | undefined,
  required: ProjectPermission,
): boolean {
  const effective = effectiveProjectPermission(user, permission);
  return (
    effective !== undefined &&
    PERMISSION_RANK[effective] >= PERMISSION_RANK[required]
  );
}

/**
 * Authorizes project-scoped routes.
 *
 * Security rule: when a route addresses an existing resource (`:id` or
 * `:projectId`), the owning project is always derived from the route/database.
 * `body.projectId` is only honoured for create routes that have no route
 * resource, and the ValidationPipe/service validate it afterwards.
 */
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
    if (request.user.role === Role.ADMIN) {
      // Admins pass regardless; the project is still recorded for realtime
      // change notifications (ProjectChangesInterceptor).
      try {
        request.projectId =
          (await this.resolveProjectId(request, metadata.resource)) ??
          undefined;
      } catch {
        // Invalid ids are rejected by the route's own pipes.
      }
      return true;
    }

    const projectId = await this.resolveProjectId(request, metadata.resource);
    if (!projectId) throw new NotFoundException('Project resource not found');
    request.projectId = projectId;

    const membership = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: request.user.id } },
      select: { permission: true, canManageMembers: true },
    });
    if (
      memberPermissionAllows(
        request.user,
        membership?.permission,
        metadata.permission,
      )
    ) {
      return true;
    }
    if (
      metadata.allowMemberManagers &&
      membership?.canManageMembers &&
      !isReadOnlyAccount(request.user)
    ) {
      return true;
    }
    throw new ForbiddenException('Insufficient project permission');
  }

  private async resolveProjectId(
    request: AuthRequest,
    resource: ProjectAccessMetadata['resource'],
  ): Promise<string | null> {
    const body = request.body as Record<string, unknown> | undefined;
    const routeId = this.uuid(this.param(request.params.id));
    const routeProjectId = this.uuid(this.param(request.params.projectId));
    // Only create routes (no route resource) may carry the project in the body.
    const bodyProjectId =
      !routeId && !routeProjectId && body?.projectId !== undefined
        ? this.uuid(String(body.projectId))
        : undefined;

    if (resource === 'project') return routeProjectId ?? routeId ?? null;
    if (resource === 'projectMember') {
      if (routeProjectId) return routeProjectId;
      if (!routeId) return null;
      const row = await this.prisma.projectMember.findUnique({
        where: { id: routeId },
      });
      return row?.projectId ?? null;
    }
    if (resource === 'tag') {
      if (!routeId) return routeProjectId ?? bodyProjectId ?? null;
      return (
        (
          await this.prisma.tag.findUnique({
            where: { id: routeId },
            select: { projectId: true },
          })
        )?.projectId ?? null
      );
    }
    if (resource === 'screen') {
      if (!routeId) return routeProjectId ?? bodyProjectId ?? null;
      return (
        (await this.prisma.screen.findUnique({ where: { id: routeId } }))
          ?.projectId ?? null
      );
    }
    if (resource === 'widget') {
      if (routeId) {
        const row = await this.prisma.widget.findUnique({
          where: { id: routeId },
          select: { screen: { select: { projectId: true } } },
        });
        return row?.screen.projectId ?? null;
      }
      const screenId = body?.screenId
        ? this.uuid(String(body.screenId))
        : undefined;
      return screenId
        ? ((
            await this.prisma.screen.findUnique({
              where: { id: screenId },
            })
          )?.projectId ?? null)
        : null;
    }
    if (routeId) {
      const row =
        resource === 'widgetBinding'
          ? await this.prisma.widgetBinding.findUnique({
              where: { id: routeId },
              select: {
                widget: {
                  select: { screen: { select: { projectId: true } } },
                },
              },
            })
          : await this.prisma.widgetAction.findUnique({
              where: { id: routeId },
              select: {
                widget: {
                  select: { screen: { select: { projectId: true } } },
                },
              },
            });
      return row?.widget.screen.projectId ?? null;
    }
    const widgetId = body?.widgetId
      ? this.uuid(String(body.widgetId))
      : undefined;
    return widgetId
      ? ((
          await this.prisma.widget.findUnique({
            where: { id: widgetId },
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
