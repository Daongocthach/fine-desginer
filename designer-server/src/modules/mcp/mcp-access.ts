import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { Role } from '../../common/enums/role.enum';
import {
  effectiveProjectPermission,
  memberPermissionAllows,
} from '../../common/guards/project-access.guard';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import type { McpToolResult } from './mcp-protocol';

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function text(value: unknown): McpToolResult {
  return {
    content: [
      {
        type: 'text',
        text:
          typeof value === 'string' ? value : JSON.stringify(value, null, 2),
      },
    ],
  };
}

export function toolError(message: string): McpToolResult {
  return { content: [{ type: 'text', text: message }], isError: true };
}

export function httpMessage(error: HttpException): string {
  const response = error.getResponse();
  const message =
    isObject(response) && 'message' in response
      ? response.message
      : error.message;
  return Array.isArray(message) ? message.join('; ') : String(message);
}

export function uuidArg(args: Record<string, unknown>, key: string): string {
  const value = args[key];
  if (typeof value !== 'string' || !UUID_PATTERN.test(value))
    throw new BadRequestException(`"${key}" phải là UUID.`);
  return value;
}

export async function listProjects(prisma: PrismaService, user: AuthUser) {
  const projects = await prisma.project.findMany({
    where:
      user.role === Role.ADMIN
        ? {}
        : { members: { some: { userId: user.id } } },
    select: {
      id: true,
      code: true,
      name: true,
      description: true,
      screenWidth: true,
      screenHeight: true,
      updatedAt: true,
      members: {
        where: { userId: user.id },
        select: { permission: true },
      },
      _count: { select: { screens: true, tags: true } },
    },
    orderBy: { updatedAt: 'desc' },
  });
  return projects.map(({ members, _count, ...project }) => ({
    ...project,
    permission:
      user.role === Role.ADMIN
        ? ProjectPermission.ADMIN
        : (effectiveProjectPermission(user, members[0]?.permission) ?? null),
    screenCount: _count.screens,
    tagCount: _count.tags,
  }));
}

export async function listScreens(prisma: PrismaService, projectId: string) {
  return prisma.screen.findMany({
    where: { projectId },
    select: {
      id: true,
      name: true,
      description: true,
      type: true,
      width: true,
      height: true,
      isStartup: true,
      designVersion: true,
      updatedAt: true,
    },
    orderBy: { name: 'asc' },
  });
}

export async function screenProject(
  prisma: PrismaService,
  screenId: string,
): Promise<string> {
  const screen = await prisma.screen.findUnique({
    where: { id: screenId },
    select: { projectId: true },
  });
  if (!screen) throw new NotFoundException('Không tìm thấy màn hình.');
  return screen.projectId;
}

/** Same rule as ProjectAccessGuard, for ids that arrive in tool arguments. */
export async function requireProject(
  prisma: PrismaService,
  user: AuthUser,
  projectId: string,
  required: ProjectPermission,
): Promise<void> {
  if (user.role === Role.ADMIN) {
    const exists = await prisma.project.count({ where: { id: projectId } });
    if (!exists) throw new NotFoundException('Không tìm thấy dự án.');
    return;
  }
  const membership = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: user.id } },
    select: { permission: true },
  });
  if (!membership) throw new NotFoundException('Không tìm thấy dự án.');
  if (!memberPermissionAllows(user, membership.permission, required))
    throw new ForbiddenException(
      required === ProjectPermission.VIEW
        ? 'Không có quyền xem dự án.'
        : 'Cần quyền sửa (EDIT) dự án.',
    );
}
