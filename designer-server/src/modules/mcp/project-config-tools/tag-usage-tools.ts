import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '../../../database/prisma.service';
import {
  collectTagUsages,
  type TagUsageReport,
} from '../../projects/project-tag-usages';
import { ReplaceTagDto } from '../../projects/project-tag-usages.controller';
import type { ConfigTool } from './config-tool.types';
import {
  PROJECT_ID_SCHEMA,
  assertKnownKeys,
  requireNonEmptyString,
  resolveProjectTag,
  validateDto,
} from './config-tool.utils';

const REPLACE_ALLOWED_KEYS = new Set([
  'projectId',
  'fromTag',
  'toTag',
  'fromTagId',
  'toTagId',
]);

/** Collects every tag reference in a project (same logic as GET /tag-usages). */
export async function collectProjectTagUsages(
  prisma: PrismaService,
  projectId: string,
): Promise<TagUsageReport> {
  const [tags, screens, widgets, handlers] = await Promise.all([
    prisma.tag.findMany({
      where: { projectId },
      select: { id: true },
      orderBy: { name: 'asc' },
    }),
    prisma.screen.findMany({
      where: { projectId },
      select: { id: true, name: true },
    }),
    prisma.widget.findMany({
      where: { screen: { projectId } },
      select: {
        id: true,
        name: true,
        type: true,
        screenId: true,
        config: true,
        bindings: {
          select: {
            tagId: true,
            property: true,
            bindingType: true,
            config: true,
          },
        },
        actions: {
          select: { event: true, action: true, target: true, config: true },
        },
      },
    }),
    prisma.eventHandler.findMany({
      where: { projectId },
      select: {
        id: true,
        screenId: true,
        event: true,
        action: true,
        target: true,
        config: true,
      },
    }),
  ]);
  return collectTagUsages(
    tags.map((tag) => tag.id),
    screens,
    widgets,
    handlers,
  );
}

export const TAG_USAGE_TOOLS: ConfigTool[] = [
  {
    name: 'find_tag_usages',
    scope: 'read',
    description:
      'Tìm tất cả nơi một tag (hoặc biến nội bộ) đang được sử dụng trong dự án: binding, công thức, write action, script, popup param, config widget và event handler.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        tag: {
          type: 'string',
          minLength: 1,
          description: 'UUID hoặc tên tag trong dự án.',
        },
      },
      required: ['projectId', 'tag'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const tagRef = requireNonEmptyString(args, 'tag', 255);
      const resolved = await resolveProjectTag(
        deps.prisma,
        ctx.projectId,
        tagRef,
      );
      const report = await collectProjectTagUsages(deps.prisma, ctx.projectId);
      const targetId = resolved.id.toLowerCase();
      const usages = report.usages.filter((item) => item.tagId === targetId);
      return {
        tagId: resolved.id,
        tagName: resolved.name,
        count: usages.length,
        usages,
      };
    },
  },
  {
    name: 'replace_tag_usages',
    scope: 'write',
    description:
      'Thay thế mọi tham chiếu của tag nguồn (fromTag) bằng tag đích (toTag) trên toàn bộ màn hình, widget, binding, action và event handler của dự án.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        fromTag: {
          type: 'string',
          minLength: 1,
          description: 'UUID hoặc tên tag nguồn cần thay.',
        },
        toTag: {
          type: 'string',
          minLength: 1,
          description: 'UUID hoặc tên tag đích thay thế.',
        },
      },
      required: ['projectId', 'fromTag', 'toTag'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      assertKnownKeys(args, REPLACE_ALLOWED_KEYS, 'replace_tag_usages');
      const fromRef =
        typeof args.fromTag === 'string' && args.fromTag.trim()
          ? args.fromTag.trim()
          : typeof args.fromTagId === 'string' && args.fromTagId.trim()
            ? args.fromTagId.trim()
            : '';
      const toRef =
        typeof args.toTag === 'string' && args.toTag.trim()
          ? args.toTag.trim()
          : typeof args.toTagId === 'string' && args.toTagId.trim()
            ? args.toTagId.trim()
            : '';
      if (!fromRef || !toRef) {
        throw new BadRequestException(
          'Cần truyền đủ "fromTag" và "toTag" (UUID hoặc tên tag).',
        );
      }
      const [from, to] = await Promise.all([
        resolveProjectTag(deps.prisma, ctx.projectId, fromRef),
        resolveProjectTag(deps.prisma, ctx.projectId, toRef),
      ]);
      const dto = await validateDto(ReplaceTagDto, {
        fromTagId: from.id,
        toTagId: to.id,
      });
      const result = await deps.tagReplace.replace(
        ctx.projectId,
        dto.fromTagId,
        dto.toTagId,
        { id: ctx.user.id, name: ctx.user.username },
      );
      return { fromTag: from, toTag: to, ...result };
    },
  },
];
