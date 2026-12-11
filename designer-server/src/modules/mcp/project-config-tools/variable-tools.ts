import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  VARIABLE_DATA_TYPES,
  VARIABLE_NAME_MAX_LENGTH,
  VARIABLE_SCOPES,
  variableNameKey,
} from '../../datasources/internal/internal-variable';
import {
  CreateVariableDto,
  UpdateVariableDto,
} from '../../tags/dto/variable.dto';
import type { ConfigTool } from './config-tool.types';
import {
  PROJECT_ID_SCHEMA,
  omitKeys,
  requireUuid,
  validateDto,
} from './config-tool.utils';
import { collectProjectTagUsages } from './tag-usage-tools';

const MAX_BATCH_VARIABLES = 50;

export const VARIABLE_TOOLS: ConfigTool[] = [
  {
    name: 'list_variables',
    scope: 'read',
    description:
      'Liệt kê tất cả biến nội bộ (internal variables) của dự án kèm dataType và scope (PROJECT hoặc SESSION).',
    inputSchema: {
      type: 'object',
      properties: { projectId: PROJECT_ID_SCHEMA },
      required: ['projectId'],
      additionalProperties: false,
    },
    async run(ctx, _args, deps) {
      return deps.variables.list(ctx.projectId);
    },
  },
  {
    name: 'create_variables',
    scope: 'write',
    description: `Tạo một hoặc nhiều biến nội bộ cho dự án (tối đa ${MAX_BATCH_VARIABLES} biến mỗi lần). Tên bắt đầu bằng chữ cái hoặc "_", chỉ chứa chữ, số, "_" hoặc ".". dataType: ${VARIABLE_DATA_TYPES.join('|')}; scope: ${VARIABLE_SCOPES.join('|')} (mặc định PROJECT).`,
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        variables: {
          type: 'array',
          minItems: 1,
          maxItems: MAX_BATCH_VARIABLES,
          items: {
            type: 'object',
            properties: {
              name: {
                type: 'string',
                minLength: 1,
                maxLength: VARIABLE_NAME_MAX_LENGTH,
              },
              dataType: { type: 'string', enum: [...VARIABLE_DATA_TYPES] },
              scope: { type: 'string', enum: [...VARIABLE_SCOPES] },
            },
            required: ['name', 'dataType'],
            additionalProperties: false,
          },
        },
      },
      required: ['projectId', 'variables'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const raw = args.variables;
      if (
        !Array.isArray(raw) ||
        raw.length === 0 ||
        raw.length > MAX_BATCH_VARIABLES
      ) {
        throw new BadRequestException(
          `"variables" phải là mảng từ 1 đến ${MAX_BATCH_VARIABLES} biến.`,
        );
      }
      const validated: CreateVariableDto[] = [];
      const seenNames = new Set<string>();
      for (let i = 0; i < raw.length; i += 1) {
        const dto = await validateDto(CreateVariableDto, raw[i]);
        const key = variableNameKey(dto.name);
        if (seenNames.has(key)) {
          throw new BadRequestException(
            `Tên biến bị trùng trong danh sách tạo: "${dto.name}".`,
          );
        }
        seenNames.add(key);
        validated.push(dto);
      }
      const created = [];
      for (const dto of validated) {
        created.push(await deps.variables.create(ctx.projectId, dto));
      }
      return { count: created.length, variables: created };
    },
  },
  {
    name: 'update_variable',
    scope: 'write',
    description:
      'Đổi tên, kiểu dữ liệu (dataType) hoặc phạm vi (scope) của một biến nội bộ. Đổi dataType hoặc scope sẽ đặt lại giá trị biến về null.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        variableId: {
          type: 'string',
          format: 'uuid',
          description: 'UUID của biến nội bộ (từ list_variables).',
        },
        name: {
          type: 'string',
          minLength: 1,
          maxLength: VARIABLE_NAME_MAX_LENGTH,
        },
        dataType: { type: 'string', enum: [...VARIABLE_DATA_TYPES] },
        scope: { type: 'string', enum: [...VARIABLE_SCOPES] },
      },
      required: ['projectId', 'variableId'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const variableId = requireUuid(args, 'variableId');
      const patch = omitKeys(args, ['projectId', 'variableId']);
      if (Object.keys(patch).length === 0) {
        throw new BadRequestException(
          'Cần truyền ít nhất một trường (name, dataType, scope) để cập nhật biến.',
        );
      }
      const dto = await validateDto(UpdateVariableDto, patch);
      return deps.variables.update(ctx.projectId, variableId, dto);
    },
  },
  {
    name: 'delete_variable',
    scope: 'write',
    description:
      'Xóa một biến nội bộ của dự án (không force). Từ chối xóa nếu biến đang được dùng bởi binding, action, script hoặc event handler và liệt kê nơi dùng.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        variableId: {
          type: 'string',
          format: 'uuid',
          description: 'UUID của biến nội bộ cần xóa.',
        },
      },
      required: ['projectId', 'variableId'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const variableId = requireUuid(args, 'variableId');
      const report = await collectProjectTagUsages(deps.prisma, ctx.projectId);
      const usages = report.usages.filter(
        (item) => item.tagId === variableId.toLowerCase(),
      );
      if (usages.length > 0) {
        const where = usages
          .slice(0, 10)
          .map(
            (u) =>
              `${u.kind}@${u.screenName ?? u.screenId ?? 'project'}` +
              `${u.widgetName ? `/${u.widgetName}` : ''}` +
              `${u.detail ? `(${u.detail})` : ''}`,
          )
          .join(', ');
        throw new ConflictException({
          message: `Không thể xóa biến vì đang được dùng ở ${usages.length} vị trí: ${where}.`,
          code: 'VARIABLE_IN_USE',
          usages,
        });
      }
      return deps.variables.remove(ctx.projectId, variableId);
    },
  },
];
