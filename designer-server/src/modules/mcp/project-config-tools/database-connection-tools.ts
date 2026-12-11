import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  CONNECTION_HOST_MAX_LENGTH,
  CONNECTION_NAME_MAX_LENGTH,
  DATABASE_NAME_MAX_LENGTH,
  DATABASE_PASSWORD_MAX_LENGTH,
  DATABASE_TYPES,
  DATABASE_USERNAME_MAX_LENGTH,
} from '../../database-connections/database-connections.constants';
import {
  CreateDatabaseConnectionDto,
  SavedDatabaseConnectionTestDto,
  UpdateDatabaseConnectionDto,
} from '../../database-connections/dto/database-connection.dto';
import { ExecuteDatabaseQueryDto } from '../../database-connections/dto/database-query.dto';
import { QUERY_MAX_ROWS } from '../../database-connections/query/query-result';
import { SQL_QUERY_MAX_LENGTH } from '../../database-connections/query/sql-guard';
import type { ConfigTool, ConfigToolDeps } from './config-tool.types';
import {
  PROJECT_ID_SCHEMA,
  maskSecrets,
  omitKeys,
  requireUuid,
  validateDto,
} from './config-tool.utils';

const CONNECTION_ID_SCHEMA = {
  type: 'string',
  format: 'uuid',
  description: 'UUID của kết nối database.',
};

const CONNECTION_CONFIG_PROPERTIES = {
  type: { type: 'string', enum: [...DATABASE_TYPES] },
  host: { type: 'string', minLength: 1, maxLength: CONNECTION_HOST_MAX_LENGTH },
  port: { type: 'integer', minimum: 1, maximum: 65535 },
  databaseName: {
    type: 'string',
    minLength: 1,
    maxLength: DATABASE_NAME_MAX_LENGTH,
  },
  username: {
    type: 'string',
    minLength: 1,
    maxLength: DATABASE_USERNAME_MAX_LENGTH,
  },
  password: {
    type: 'string',
    minLength: 1,
    maxLength: DATABASE_PASSWORD_MAX_LENGTH,
  },
  tlsEnabled: { type: 'boolean' },
  tlsVerifyCertificate: { type: 'boolean' },
  connectTimeoutMs: {
    type: 'integer',
    minimum: 1000,
    maximum: 60000,
    multipleOf: 1000,
    description: 'Bội số của 1000 (1000..60000 ms).',
  },
};

/** Datasources (DATABASE_QUERY) and screens (DATA_TABLE widgets) that read from a connection. */
async function connectionUsages(
  deps: ConfigToolDeps,
  projectId: string,
  connectionId: string,
) {
  const pattern = `%${connectionId}%`;
  const [datasources, screens] = await Promise.all([
    deps.prisma.datasource.findMany({
      where: {
        projectId,
        config: { path: ['connectionId'], equals: connectionId },
      },
      select: { id: true, name: true },
    }),
    deps.prisma.$queryRaw<{ id: string; name: string }[]>`
      SELECT s.id, s.name FROM screens s
      WHERE s.project_id = ${projectId}::uuid
        AND (EXISTS (SELECT 1 FROM screen_documents d
                     WHERE d.screen_id = s.id AND d.document::text LIKE ${pattern})
          OR EXISTS (SELECT 1 FROM widgets w
                     WHERE w.screen_id = s.id AND w.config::text LIKE ${pattern}))`,
  ]);
  return { datasources, screens };
}

export const DATABASE_CONNECTION_TOOLS: ConfigTool[] = [
  {
    name: 'create_database_connection',
    scope: 'write',
    description: `Tạo mới một kết nối cơ sở dữ liệu ngoài (${DATABASE_TYPES.join(', ')}) cho dự án. Mật khẩu được mã hóa và không bao giờ trả lại trong kết quả.`,
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        name: {
          type: 'string',
          minLength: 1,
          maxLength: CONNECTION_NAME_MAX_LENGTH,
        },
        ...CONNECTION_CONFIG_PROPERTIES,
      },
      required: [
        'projectId',
        'name',
        'type',
        'host',
        'port',
        'databaseName',
        'username',
        'password',
      ],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const dto = await validateDto(
        CreateDatabaseConnectionDto,
        omitKeys(args, ['projectId']),
      );
      const created = await deps.databaseConnections.create(ctx.projectId, dto);
      return maskSecrets(created);
    },
  },
  {
    name: 'update_database_connection',
    scope: 'write',
    description:
      'Cập nhật thông tin kết nối cơ sở dữ liệu ngoài. Bỏ qua password để giữ mật khẩu đã lưu (chỉ tái sử dụng được khi không đổi host/port/loại/TLS theo quy tắc bảo mật).',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        connectionId: CONNECTION_ID_SCHEMA,
        name: {
          type: 'string',
          minLength: 1,
          maxLength: CONNECTION_NAME_MAX_LENGTH,
        },
        ...CONNECTION_CONFIG_PROPERTIES,
      },
      required: ['projectId', 'connectionId'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const connectionId = requireUuid(args, 'connectionId');
      const patch = omitKeys(args, ['projectId', 'connectionId']);
      if (Object.keys(patch).length === 0) {
        throw new BadRequestException(
          'Cần truyền ít nhất một trường để cập nhật kết nối database.',
        );
      }
      const dto = await validateDto(UpdateDatabaseConnectionDto, patch);
      const updated = await deps.databaseConnections.update(
        ctx.projectId,
        connectionId,
        dto,
      );
      return maskSecrets(updated);
    },
  },
  {
    name: 'delete_database_connection',
    scope: 'write',
    description:
      'Xóa một kết nối cơ sở dữ liệu ngoài. Nếu datasource DATABASE_QUERY hoặc widget (dataConnectionId) còn dùng kết nối thì trả lỗi kèm danh sách; force: true để vẫn xóa (các chỗ đó sẽ mất dữ liệu).',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        connectionId: CONNECTION_ID_SCHEMA,
        force: { type: 'boolean' },
      },
      required: ['projectId', 'connectionId'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const connectionId = requireUuid(args, 'connectionId');
      if (args.force !== true) {
        const usages = await connectionUsages(
          deps,
          ctx.projectId,
          connectionId,
        );
        if (usages.datasources.length || usages.screens.length)
          throw new ConflictException(
            `Kết nối đang được dùng. Gỡ các chỗ dùng trước, hoặc gọi lại với force: true.\n${JSON.stringify(usages, null, 2)}`,
          );
      }
      return deps.databaseConnections.remove(ctx.projectId, connectionId);
    },
  },
  {
    name: 'test_database_connection',
    scope: 'write',
    description:
      'Kiểm tra kết nối tới cơ sở dữ liệu đã lưu (và ghi nhận trạng thái test). Có thể truyền override để thử cấu hình tạm mà không ghi đè trạng thái đã lưu.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        connectionId: CONNECTION_ID_SCHEMA,
        override: {
          type: 'object',
          properties: CONNECTION_CONFIG_PROPERTIES,
          required: [
            'type',
            'host',
            'port',
            'databaseName',
            'username',
            'tlsEnabled',
            'tlsVerifyCertificate',
            'connectTimeoutMs',
          ],
          additionalProperties: false,
        },
      },
      required: ['projectId', 'connectionId'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const connectionId = requireUuid(args, 'connectionId');
      const dto = await validateDto(
        SavedDatabaseConnectionTestDto,
        omitKeys(args, ['projectId', 'connectionId']),
      );
      const result = await deps.databaseConnections.testSaved(
        ctx.projectId,
        connectionId,
        dto,
        ctx.user.id,
      );
      return maskSecrets(result);
    },
  },
  {
    name: 'query_database',
    scope: 'read',
    description:
      'Chạy 1 câu truy vấn SELECT chỉ đọc (hoặc WITH ... SELECT) trên kết nối database đã lưu trong giao dịch read-only có giới hạn thời gian và số dòng.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        connectionId: CONNECTION_ID_SCHEMA,
        query: {
          type: 'string',
          minLength: 1,
          maxLength: SQL_QUERY_MAX_LENGTH,
          description:
            'Một câu SELECT chỉ đọc (không INSERT/UPDATE/DELETE/DDL).',
        },
        maxRows: {
          type: 'integer',
          minimum: 1,
          maximum: QUERY_MAX_ROWS,
        },
      },
      required: ['projectId', 'connectionId', 'query'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const connectionId = requireUuid(args, 'connectionId');
      const dto = await validateDto(
        ExecuteDatabaseQueryDto,
        omitKeys(args, ['projectId', 'connectionId']),
      );
      return deps.databaseQueries.execute({
        projectId: ctx.projectId,
        connectionId,
        sql: dto.query,
        maxRows: dto.maxRows,
        includeDetail: true,
      });
    },
  },
];
