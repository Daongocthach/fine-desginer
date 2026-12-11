import { BadRequestException, ConflictException } from '@nestjs/common';
import { CreateDatasourceDto } from '../../datasources/dto/create-datasource.dto';
import { TestConnectionDto } from '../../datasources/dto/test-connection.dto';
import { UpdateDatasourceDto } from '../../datasources/dto/update-datasource.dto';
import {
  MODBUS_AREAS,
  MODBUS_BAUD_RATES,
  MODBUS_DATA_BITS,
  MODBUS_PARITIES,
  MODBUS_RTU_TRANSPORTS,
  MODBUS_STOP_BITS,
} from '../../datasources/modbus/modbus.constants';
import { MQTT_QOS } from '../../datasources/mqtt/mqtt.constants';
import {
  HTTP_API_BODY_TYPES,
  HTTP_API_METHODS,
} from '../../datasources/http-api/http-api.config';
import type { ConfigTool } from './config-tool.types';
import {
  PROJECT_ID_SCHEMA,
  maskSecrets,
  omitKeys,
  requireUuid,
  validateDto,
} from './config-tool.utils';

const DATASOURCE_TYPES = [
  'OPC_UA',
  'MODBUS_TCP',
  'MODBUS_RTU',
  'MQTT',
  'SIMULATOR',
  'DATABASE_QUERY',
  'HTTP_API',
] as const;

const DATASOURCE_CONFIG_DOC = [
  'Các loại datasource và trường config bắt buộc:',
  '- OPC_UA: config.endpoint (URL opc.tcp://...); tùy chọn securityMode, securityPolicy, connectionTimeoutMs, authentication ({type:"anonymous"|"username", username?, password?}).',
  '- MODBUS_TCP: config.host (IP/hostname); tùy chọn port (mặc định 502), unitId (0..255), timeoutMs (500..30000), pollIntervalMs (1000..60000).',
  `- MODBUS_RTU: config.transport (${MODBUS_RTU_TRANSPORTS.join('|')}); với RTU/ASCII bắt buộc path (/dev/ttyUSB0 hoặc COM3), tùy chọn baudRate (${MODBUS_BAUD_RATES.join('/')}), dataBits (${MODBUS_DATA_BITS.join('/')}), parity (${MODBUS_PARITIES.join('/')}), stopBits (${MODBUS_STOP_BITS.join('/')}), unitId (1..247); với RTU_OVER_TCP bắt buộc host, tùy chọn port, unitId.`,
  `- MQTT: config.endpoint (mqtt://, mqtts://, ws://, wss://); tùy chọn username, password, clientId, qos (${MQTT_QOS.join('|')}), connectTimeoutMs, cleanSession, will.`,
  '- SIMULATOR: không có trường config bắt buộc (config: {}).',
  '- DATABASE_QUERY: bắt buộc config.connectionId (UUID kết nối DB của dự án) và config.sql (1 câu SELECT chỉ đọc); tùy chọn keyColumn, pollIntervalMs (1000..60000).',
  `- HTTP_API: bắt buộc config.url (http/https) và config.method (${HTTP_API_METHODS.join('|')}); tùy chọn headers, bodyType (${HTTP_API_BODY_TYPES.join('|')}), body, formFields, dataPath, keyColumn, pollIntervalMs, auth ({type:"none"} hoặc {type:"bearer", variable, loginFunction?, refreshFunction?}), saveToVariables.`,
].join('\n');

const DATASOURCE_ID_SCHEMA = {
  type: 'string',
  format: 'uuid',
  description: 'UUID của datasource.',
};

export const DATASOURCE_TOOLS: ConfigTool[] = [
  {
    name: 'get_datasource',
    scope: 'read',
    description:
      'Đọc chi tiết một datasource của dự án. Các mật khẩu, token và header nhạy cảm trong config được che thành "***".',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        datasourceId: DATASOURCE_ID_SCHEMA,
      },
      required: ['projectId', 'datasourceId'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const datasourceId = requireUuid(args, 'datasourceId');
      const datasource = await deps.datasources.findOne(
        ctx.projectId,
        datasourceId,
      );
      return maskSecrets(datasource);
    },
  },
  {
    name: 'create_datasource',
    scope: 'write',
    description: `Tạo mới một datasource cho dự án.\n${DATASOURCE_CONFIG_DOC}`,
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        externalId: {
          type: 'string',
          minLength: 1,
          maxLength: 255,
          description: 'Mã định danh ngoài (ví dụ "plc-line-1").',
        },
        name: {
          type: 'string',
          minLength: 1,
          maxLength: 150,
          description: 'Tên kết nối (duy nhất trong dự án).',
        },
        type: {
          type: 'string',
          enum: [...DATASOURCE_TYPES],
          description: 'Giao thức/loại datasource.',
        },
        config: {
          type: 'object',
          description: 'Cấu hình giao thức tương ứng với type.',
          additionalProperties: true,
        },
      },
      required: ['projectId', 'externalId', 'name', 'type'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const dto = await validateDto(
        CreateDatasourceDto,
        omitKeys(args, ['projectId']),
      );
      const created = await deps.datasources.create(ctx.projectId, dto);
      return maskSecrets(created);
    },
  },
  {
    name: 'update_datasource',
    scope: 'write',
    description: `Cập nhật thông tin hoặc cấu hình một datasource của dự án. Các secret không truyền lại khi giữ nguyên endpoint sẽ được giữ nguyên phía server.\n${DATASOURCE_CONFIG_DOC}`,
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        datasourceId: DATASOURCE_ID_SCHEMA,
        externalId: { type: 'string', minLength: 1, maxLength: 255 },
        name: { type: 'string', minLength: 1, maxLength: 150 },
        type: { type: 'string', enum: [...DATASOURCE_TYPES] },
        config: { type: 'object', additionalProperties: true },
      },
      required: ['projectId', 'datasourceId'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const datasourceId = requireUuid(args, 'datasourceId');
      const patch = omitKeys(args, ['projectId', 'datasourceId']);
      if (Object.keys(patch).length === 0) {
        throw new BadRequestException(
          'Cần truyền ít nhất một trường để cập nhật datasource.',
        );
      }
      const dto = await validateDto(UpdateDatasourceDto, patch);
      const updated = await deps.datasources.update(
        ctx.projectId,
        datasourceId,
        dto,
      );
      return maskSecrets(updated);
    },
  },
  {
    name: 'test_datasource',
    scope: 'write',
    description:
      'Kiểm tra kết nối của một datasource đã lưu. Với MODBUS_TCP/MODBUS_RTU có thể truyền thêm tagId hoặc probe ({area, offset, quantity}) để đọc thử thanh ghi/bit.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        datasourceId: DATASOURCE_ID_SCHEMA,
        tagId: {
          type: 'string',
          format: 'uuid',
          description: 'Tùy chọn (Modbus): UUID tag thuộc kết nối để đọc thử.',
        },
        probe: {
          type: 'object',
          description: 'Tùy chọn (Modbus): dải thanh ghi/bit để đọc thử.',
          properties: {
            area: { type: 'string', enum: [...MODBUS_AREAS] },
            offset: { type: 'integer', minimum: 0, maximum: 65535 },
            quantity: { type: 'integer', minimum: 1, maximum: 125 },
          },
          required: ['area', 'offset'],
          additionalProperties: false,
        },
      },
      required: ['projectId', 'datasourceId'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const datasourceId = requireUuid(args, 'datasourceId');
      const dto = await validateDto(
        TestConnectionDto,
        omitKeys(args, ['projectId', 'datasourceId']),
      );
      const result = await deps.datasources.testConnection(
        ctx.projectId,
        datasourceId,
        dto,
      );
      return maskSecrets(result);
    },
  },
  {
    name: 'delete_datasource',
    scope: 'write',
    description:
      'Xóa một datasource của dự án (không force). Từ chối xóa nếu datasource vẫn còn tag đang tồn tại và trả về thông tin sử dụng.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        datasourceId: DATASOURCE_ID_SCHEMA,
      },
      required: ['projectId', 'datasourceId'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const datasourceId = requireUuid(args, 'datasourceId');
      const usage = await deps.datasources.usage(ctx.projectId, datasourceId);
      if (usage.tagCount > 0 || usage.bindingCount > 0) {
        const sampleTags = deps.prisma?.tag?.findMany
          ? await deps.prisma.tag.findMany({
              where: { projectId: ctx.projectId, datasourceId },
              select: { id: true, name: true },
              orderBy: { name: 'asc' },
              take: 20,
            })
          : [];
        const tagSummary = sampleTags.length
          ? ` Các tag tiêu biểu: ${sampleTags.map((t) => `${t.name} (${t.id})`).join(', ')}.`
          : '';
        throw new ConflictException({
          message: `Không thể xóa datasource "${usage.name}" vì còn ${usage.tagCount} tag và ${usage.bindingCount} binding đang sử dụng.${tagSummary}`,
          code: 'DATASOURCE_IN_USE',
          usage: { ...usage, sampleTags },
        });
      }
      const deleted = await deps.datasources.remove(
        ctx.projectId,
        datasourceId,
        false,
      );
      return maskSecrets(deleted);
    },
  },
];
