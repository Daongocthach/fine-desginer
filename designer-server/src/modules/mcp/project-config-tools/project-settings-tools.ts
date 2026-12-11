import { BadRequestException } from '@nestjs/common';
import { ProjectStatus } from '@prisma/client';
import { UpdateProjectDto } from '../../projects/dto/update-project.dto';
import { UpdateProjectRuntimePortDto } from '../../projects/dto/update-runtime-port.dto';
import { UpdateScreenDto } from '../../screens/dto/update-screen.dto';
import type { ConfigTool } from './config-tool.types';
import {
  PROJECT_ID_SCHEMA,
  omitKeys,
  requireNonEmptyString,
  resolveProjectScreen,
  validateDto,
} from './config-tool.utils';

export const PROJECT_SETTINGS_TOOLS: ConfigTool[] = [
  {
    name: 'get_project_settings',
    scope: 'read',
    description:
      'Đọc cài đặt hiện tại của dự án (tên, mã, mô tả, kích thước/theme màn hình, runtimeSimulation, hmiTheme, cổng runtime...).',
    inputSchema: {
      type: 'object',
      properties: { projectId: PROJECT_ID_SCHEMA },
      required: ['projectId'],
      additionalProperties: false,
    },
    async run(ctx, _args, deps) {
      const [project, runtimePort] = await Promise.all([
        deps.projects.findOne(ctx.projectId, ctx.user),
        deps.runtimePorts.get(ctx.projectId),
      ]);
      return {
        ...project,
        runtimePortRange: {
          first: runtimePort.first,
          last: runtimePort.last,
        },
      };
    },
  },
  {
    name: 'update_project_settings',
    scope: 'write',
    description:
      'Cập nhật cài đặt dự án (name, code, description, status, screenWidth, screenHeight, screenTheme, screenBackground, runtimeSimulation, hmiTheme, thumbnailUrl, runtimeFaviconUrl). Lưu ý: thay đổi screenWidth/screenHeight sẽ cập nhật kích thước các màn hình PAGE.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        name: { type: 'string', minLength: 1, maxLength: 150 },
        code: { type: 'string', maxLength: 50 },
        description: { type: 'string', maxLength: 1000 },
        status: {
          type: 'string',
          enum: [ProjectStatus.STOPPED, ProjectStatus.RUNNING],
        },
        thumbnailUrl: { type: 'string', maxLength: 2048 },
        screenWidth: { type: 'integer', minimum: 1, maximum: 16384 },
        screenHeight: { type: 'integer', minimum: 1, maximum: 16384 },
        screenTheme: { type: 'string', enum: ['light', 'dark'] },
        screenBackground: { type: 'string', maxLength: 100 },
        runtimeFaviconUrl: { type: 'string', maxLength: 2048 },
        hmiTheme: { type: ['object', 'null'], additionalProperties: true },
        runtimeSimulation: { type: 'boolean' },
      },
      required: ['projectId'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const patch = omitKeys(args, ['projectId']);
      if (Object.keys(patch).length === 0) {
        throw new BadRequestException(
          'Cần truyền ít nhất một trường cài đặt để cập nhật dự án.',
        );
      }
      const dto = await validateDto(UpdateProjectDto, patch);
      return deps.projects.update(ctx.projectId, dto, ctx.user);
    },
  },
  {
    name: 'set_runtime_port',
    scope: 'write',
    description:
      'Gán cổng HTTP runtime riêng cho dự án (số nguyên trong dải cho phép 1024..65535) hoặc truyền null để bỏ gán.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        port: {
          type: ['integer', 'null'],
          minimum: 1024,
          maximum: 65535,
          description: 'Số cổng runtime hoặc null để bỏ gán.',
        },
      },
      required: ['projectId', 'port'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      if (!Object.hasOwn(args, 'port')) {
        throw new BadRequestException(
          '"port" là bắt buộc (số nguyên hoặc null).',
        );
      }
      const dto = await validateDto(UpdateProjectRuntimePortDto, {
        port: args.port,
      });
      return deps.runtimePorts.set(ctx.projectId, dto.port);
    },
  },
  {
    name: 'set_startup_screen',
    scope: 'write',
    description:
      'Đặt màn hình khởi động (startup screen) của dự án theo UUID hoặc tên màn hình. Chỉ áp dụng cho màn hình loại PAGE (không hỗ trợ POPUP).',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        screen: {
          type: 'string',
          minLength: 1,
          description:
            'UUID hoặc tên màn hình muốn đặt làm màn hình khởi động.',
        },
      },
      required: ['projectId', 'screen'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const screenRef = requireNonEmptyString(args, 'screen', 255);
      const resolved = await resolveProjectScreen(
        deps.prisma,
        ctx.projectId,
        screenRef,
      );
      if (resolved.type === 'POPUP') {
        throw new BadRequestException(
          `Màn hình "${resolved.name}" là POPUP nên không thể đặt làm màn hình khởi động.`,
        );
      }
      const dto = await validateDto(UpdateScreenDto, { isStartup: true });
      const updated = await deps.screens.update(resolved.id, dto);
      return {
        id: updated.id,
        name: updated.name,
        isStartup: updated.isStartup,
      };
    },
  },
];
