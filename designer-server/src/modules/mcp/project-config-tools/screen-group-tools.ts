import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  CreateScreenGroupDto,
  UpdateScreenGroupDto,
} from '../../screens/dto/screen-group.dto';
import { SaveScreenLayoutDto } from '../../screens/dto/screen-layout.dto';
import type { ConfigTool } from './config-tool.types';
import {
  PROJECT_ID_SCHEMA,
  omitKeys,
  requireUuid,
  validateDto,
} from './config-tool.utils';

const GROUP_ID_SCHEMA = {
  type: 'string',
  format: 'uuid',
  description: 'UUID của nhóm màn hình.',
};

export const SCREEN_GROUP_TOOLS: ConfigTool[] = [
  {
    name: 'list_screen_groups',
    scope: 'read',
    description:
      'Liệt kê tất cả nhóm màn hình (screen groups) của dự án theo thứ tự hiển thị.',
    inputSchema: {
      type: 'object',
      properties: { projectId: PROJECT_ID_SCHEMA },
      required: ['projectId'],
      additionalProperties: false,
    },
    async run(ctx, _args, deps) {
      return deps.screenGroups.list(ctx.projectId);
    },
  },
  {
    name: 'create_screen_group',
    scope: 'write',
    description:
      'Tạo một nhóm màn hình mới trong dự án (có thể lồng trong nhóm cha qua parentId).',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        name: { type: 'string', minLength: 1, maxLength: 200 },
        parentId: {
          type: ['string', 'null'],
          format: 'uuid',
          description: 'UUID nhóm cha (tùy chọn, null nếu ở cấp gốc).',
        },
      },
      required: ['projectId', 'name'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const dto = await validateDto(
        CreateScreenGroupDto,
        omitKeys(args, ['projectId']),
      );
      return deps.screenGroups.create(ctx.projectId, dto);
    },
  },
  {
    name: 'update_screen_group',
    scope: 'write',
    description:
      'Đổi tên hoặc trạng thái thu gọn (collapsed) của một nhóm màn hình.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        groupId: GROUP_ID_SCHEMA,
        name: { type: 'string', minLength: 1, maxLength: 200 },
        collapsed: { type: 'boolean' },
      },
      required: ['projectId', 'groupId'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const groupId = requireUuid(args, 'groupId');
      const patch = omitKeys(args, ['projectId', 'groupId']);
      if (Object.keys(patch).length === 0) {
        throw new BadRequestException(
          'Cần truyền ít nhất một trường (name hoặc collapsed) để cập nhật nhóm màn hình.',
        );
      }
      const dto = await validateDto(UpdateScreenGroupDto, patch);
      return deps.screenGroups.update(ctx.projectId, groupId, dto);
    },
  },
  {
    name: 'delete_screen_group',
    scope: 'write',
    description:
      'Xóa một nhóm màn hình rỗng (không force). Từ chối xóa nếu nhóm vẫn đang chứa màn hình hoặc nhóm con và trả về danh sách nơi dùng.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        groupId: GROUP_ID_SCHEMA,
      },
      required: ['projectId', 'groupId'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const groupId = requireUuid(args, 'groupId');
      const [screens, childGroups] = await Promise.all([
        deps.prisma.screen.findMany({
          where: { projectId: ctx.projectId, groupId },
          select: { id: true, name: true },
          orderBy: { name: 'asc' },
        }),
        deps.prisma.screenGroup.findMany({
          where: { projectId: ctx.projectId, parentId: groupId },
          select: { id: true, name: true },
          orderBy: { name: 'asc' },
        }),
      ]);
      if (screens.length > 0 || childGroups.length > 0) {
        const parts: string[] = [];
        if (screens.length > 0) {
          parts.push(
            `${screens.length} màn hình (${screens.map((s) => s.name).join(', ')})`,
          );
        }
        if (childGroups.length > 0) {
          parts.push(
            `${childGroups.length} nhóm con (${childGroups.map((g) => g.name).join(', ')})`,
          );
        }
        throw new ConflictException({
          message: `Không thể xóa nhóm màn hình vì vẫn chứa ${parts.join(' và ')}. Hãy chuyển chúng ra ngoài bằng set_screen_layout trước.`,
          code: 'SCREEN_GROUP_IN_USE',
          screens,
          childGroups,
        });
      }
      return deps.screenGroups.remove(ctx.projectId, groupId);
    },
  },
  {
    name: 'set_screen_layout',
    scope: 'write',
    description:
      'Sắp xếp cây nhóm màn hình (parentId, sortOrder) và vị trí/nhóm của từng màn hình (groupId, sortOrder) trong một giao dịch.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        groups: {
          type: 'array',
          maxItems: 500,
          items: {
            type: 'object',
            properties: {
              id: { type: 'string', format: 'uuid' },
              parentId: { type: ['string', 'null'], format: 'uuid' },
              sortOrder: { type: 'integer', minimum: 0 },
            },
            required: ['id', 'parentId', 'sortOrder'],
            additionalProperties: false,
          },
        },
        screens: {
          type: 'array',
          maxItems: 2000,
          items: {
            type: 'object',
            properties: {
              id: { type: 'string', format: 'uuid' },
              groupId: { type: ['string', 'null'], format: 'uuid' },
              sortOrder: { type: 'integer', minimum: 0 },
            },
            required: ['id', 'groupId', 'sortOrder'],
            additionalProperties: false,
          },
        },
      },
      required: ['projectId', 'groups', 'screens'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const dto = await validateDto(
        SaveScreenLayoutDto,
        omitKeys(args, ['projectId']),
      );
      return deps.screenGroups.saveLayout(ctx.projectId, dto);
    },
  },
];
