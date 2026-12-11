import { BadRequestException } from '@nestjs/common';
import { ALARM_KINDS } from '../../monitoring/alarm-evaluator';
import { TagMonitoringDto } from '../../monitoring/monitoring.dto';
import type { ConfigTool } from './config-tool.types';
import {
  PROJECT_ID_SCHEMA,
  assertKnownKeys,
  isPlainObject,
  requireNonEmptyString,
  resolveProjectTag,
  validateDto,
} from './config-tool.utils';

const MAX_MONITORING_BATCH = 50;

const ALLOWED_ITEM_KEYS = new Set([
  'tag',
  'history',
  'historyEnabled',
  'historyDeadband',
  'alarms',
]);

const ALLOWED_HISTORY_KEYS = new Set(['enabled', 'deadband']);

const ALARM_ITEM_SCHEMA = {
  type: 'object',
  properties: {
    id: {
      type: 'string',
      format: 'uuid',
      description: 'UUID alarm hiện có để cập nhật; bỏ trống để tạo mới.',
    },
    kind: {
      type: 'string',
      enum: [...ALARM_KINDS],
      description:
        'Loại cảnh báo: HIHI/HI/LO/LOLO (cần limit số), ON/OFF (boolean), EQ/NE (cần limit hoặc limitText).',
    },
    limit: { type: ['number', 'null'] },
    limitText: { type: ['string', 'null'], maxLength: 200 },
    deadband: { type: 'number', minimum: 0 },
    delayMs: { type: 'integer', minimum: 0, maximum: 3600000 },
    priority: {
      type: 'integer',
      minimum: 1,
      maximum: 4,
      description: 'Độ ưu tiên 1 (cao nhất) đến 4 (thấp nhất).',
    },
    message: { type: 'string', minLength: 1, maxLength: 500 },
    enabled: { type: 'boolean' },
  },
  required: ['kind', 'message'],
  additionalProperties: false,
};

const HISTORY_SCHEMA = {
  oneOf: [
    { type: 'boolean' },
    {
      type: 'object',
      properties: {
        enabled: { type: 'boolean' },
        deadband: { type: 'number', minimum: 0 },
      },
      additionalProperties: false,
    },
  ],
  description:
    'Cấu hình lưu lịch sử (historian): boolean hoặc {enabled?, deadband?}.',
};

const MONITORING_ITEM_SCHEMA = {
  type: 'object',
  properties: {
    tag: {
      type: 'string',
      minLength: 1,
      description: 'UUID hoặc tên tag trong dự án.',
    },
    history: HISTORY_SCHEMA,
    historyEnabled: { type: 'boolean' },
    historyDeadband: { type: 'number', minimum: 0 },
    alarms: {
      type: 'array',
      maxItems: 20,
      items: ALARM_ITEM_SCHEMA,
      description: 'Toàn bộ danh sách alarm của tag (thay thế danh sách cũ).',
    },
  },
  required: ['tag', 'alarms'],
  additionalProperties: false,
};

function normalizeMonitoringPayload(
  raw: Record<string, unknown>,
): Record<string, unknown> {
  assertKnownKeys(raw, ALLOWED_ITEM_KEYS, 'cấu hình monitoring');
  const payload: Record<string, unknown> = { alarms: raw.alarms };

  if (raw.history !== undefined) {
    if (typeof raw.history === 'boolean') {
      payload.historyEnabled = raw.history;
    } else if (isPlainObject(raw.history)) {
      assertKnownKeys(raw.history, ALLOWED_HISTORY_KEYS, 'history');
      if (raw.history.enabled !== undefined) {
        payload.historyEnabled = raw.history.enabled;
      }
      if (raw.history.deadband !== undefined) {
        payload.historyDeadband = raw.history.deadband;
      }
    } else {
      throw new BadRequestException(
        '"history" phải là boolean hoặc object { enabled?, deadband? }.',
      );
    }
  }
  if (raw.historyEnabled !== undefined) {
    payload.historyEnabled = raw.historyEnabled;
  }
  if (raw.historyDeadband !== undefined) {
    payload.historyDeadband = raw.historyDeadband;
  }
  return payload;
}

export const MONITORING_TOOLS: ConfigTool[] = [
  {
    name: 'get_tag_monitoring',
    scope: 'read',
    description:
      'Đọc cấu hình cảnh báo (alarms) và lưu lịch sử (historyEnabled, historyDeadband) của một tag theo UUID hoặc tên tag.',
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
      const result = await deps.alarms.tagMonitoring(
        ctx.projectId,
        resolved.id,
      );
      return { ...result, tagName: resolved.name };
    },
  },
  {
    name: 'set_tag_monitoring',
    scope: 'write',
    description: `Thiết lập cảnh báo (alarms) và lưu lịch sử (history) cho một tag ({projectId, tag, history?, alarms}) hoặc nhiều tag cùng lúc ({projectId, items:[...]}, tối đa ${MAX_MONITORING_BATCH} tag). Tham số tag nhận UUID hoặc tên tag. Danh sách alarms thay thế toàn bộ alarm hiện có của tag đó.`,
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        tag: {
          type: 'string',
          minLength: 1,
          description: 'UUID hoặc tên tag (dùng cho chế độ 1 tag).',
        },
        history: HISTORY_SCHEMA,
        historyEnabled: { type: 'boolean' },
        historyDeadband: { type: 'number', minimum: 0 },
        alarms: {
          type: 'array',
          maxItems: 20,
          items: ALARM_ITEM_SCHEMA,
        },
        items: {
          type: 'array',
          minItems: 1,
          maxItems: MAX_MONITORING_BATCH,
          items: MONITORING_ITEM_SCHEMA,
          description: `Chế độ nhiều tag (tối đa ${MAX_MONITORING_BATCH} tag). Không dùng đồng thời với "tag".`,
        },
      },
      required: ['projectId'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const hasItems = args.items !== undefined;
      const hasSingle = args.tag !== undefined;
      if (hasItems === hasSingle) {
        throw new BadRequestException(
          'Cần truyền hoặc "tag" (+ "alarms") cho 1 tag, hoặc "items" cho nhiều tag (không truyền cả hai).',
        );
      }

      const rawItems: Record<string, unknown>[] = [];
      if (hasItems) {
        if (
          !Array.isArray(args.items) ||
          args.items.length === 0 ||
          args.items.length > MAX_MONITORING_BATCH
        ) {
          throw new BadRequestException(
            `"items" phải là mảng từ 1 đến ${MAX_MONITORING_BATCH} mục.`,
          );
        }
        for (const item of args.items) {
          if (!isPlainObject(item)) {
            throw new BadRequestException(
              'Mỗi phần tử trong "items" phải là object.',
            );
          }
          rawItems.push(item);
        }
      } else {
        const { projectId: _projectId, items: _items, ...single } = args;
        rawItems.push(single);
      }

      const prepared: Array<{
        tag: { id: string; name: string };
        dto: TagMonitoringDto;
      }> = [];
      for (const rawItem of rawItems) {
        const tagRef = requireNonEmptyString(rawItem, 'tag', 255);
        const dto = await validateDto(
          TagMonitoringDto,
          normalizeMonitoringPayload(rawItem),
        );
        const tag = await resolveProjectTag(deps.prisma, ctx.projectId, tagRef);
        prepared.push({ tag, dto });
      }

      const actor = { id: ctx.user.id, name: ctx.user.username };
      const results = [];
      for (const entry of prepared) {
        const saved = await deps.alarms.saveTagMonitoring(
          ctx.projectId,
          entry.tag.id,
          entry.dto,
          actor,
        );
        results.push({ ...saved, tagName: entry.tag.name });
      }
      return hasItems
        ? { updated: results.length, items: results }
        : results[0];
    },
  },
];
