import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  RuntimeAddColumnDto,
  RuntimeCreateTableDto,
  RuntimeRowValuesDto,
} from '../../runtime/dto/runtime-data.dto';
import {
  COLUMN_TYPES,
  assertExistingTableName,
} from '../../runtime/runtime-sql.utils';
import type { ConfigTool } from './config-tool.types';
import {
  PROJECT_ID_SCHEMA,
  isPlainObject,
  omitKeys,
  requireNonEmptyString,
  validateDto,
} from './config-tool.utils';

const MAX_COLUMNS_BATCH = 50;
const MAX_ROWS_BATCH = 200;

/**
 * Advertised identifier pattern: IDENTIFIER_PATTERN without its `sqlite_`
 * lookahead, which some MCP clients (Go regexp) reject, refusing every tool
 * of the server. The DTOs still check the full pattern.
 */
const IDENTIFIER_SCHEMA_PATTERN = '^[A-Za-z_][A-Za-z0-9_]{0,63}$';

const COLUMN_BASE_PROPERTIES = {
  name: {
    type: 'string',
    pattern: IDENTIFIER_SCHEMA_PATTERN,
    maxLength: 64,
  },
  type: { type: 'string', enum: [...COLUMN_TYPES] },
  notNull: { type: 'boolean' },
  defaultValue: { type: ['string', 'number', 'null'] },
};

export const RUNTIME_DATA_TOOLS: ConfigTool[] = [
  {
    name: 'list_runtime_tables',
    scope: 'read',
    description:
      'Liệt kê các bảng dữ liệu SQLite runtime (tên bảng và số dòng) hiện có của dự án. Không tự tạo file database nếu chưa tồn tại.',
    inputSchema: {
      type: 'object',
      properties: { projectId: PROJECT_ID_SCHEMA },
      required: ['projectId'],
      additionalProperties: false,
    },
    async run(ctx, _args, deps) {
      const info = await deps.runtimeData.info(ctx.projectId);
      return {
        exists: info.exists,
        schemaVersion: info.schemaVersion,
        tables: info.tables,
      };
    },
  },
  {
    name: 'create_runtime_table',
    scope: 'write',
    description: `Tạo bảng dữ liệu mới trong SQLite runtime của dự án. Kiểu cột hợp lệ: ${COLUMN_TYPES.join(', ')}. Tên bảng/cột không bắt đầu bằng "sqlite_".`,
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        name: {
          type: 'string',
          pattern: IDENTIFIER_SCHEMA_PATTERN,
          maxLength: 64,
        },
        columns: {
          type: 'array',
          minItems: 1,
          maxItems: 64,
          items: {
            type: 'object',
            properties: {
              ...COLUMN_BASE_PROPERTIES,
              primaryKey: { type: 'boolean' },
            },
            required: ['name', 'type'],
            additionalProperties: false,
          },
        },
      },
      required: ['projectId', 'name', 'columns'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const dto = await validateDto(
        RuntimeCreateTableDto,
        omitKeys(args, ['projectId']),
      );
      return deps.runtimeDataEdit.createTable(ctx.projectId, dto, ctx.user);
    },
  },
  {
    name: 'add_runtime_columns',
    scope: 'write',
    description: `Thêm một hoặc nhiều cột vào bảng dữ liệu runtime hiện có (tối đa ${MAX_COLUMNS_BATCH} cột mỗi lần). Cột NOT NULL bắt buộc có defaultValue khác null.`,
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        table: {
          type: 'string',
          minLength: 1,
          maxLength: 256,
          description: 'Tên bảng runtime đã tồn tại.',
        },
        columns: {
          type: 'array',
          minItems: 1,
          maxItems: MAX_COLUMNS_BATCH,
          items: {
            type: 'object',
            properties: COLUMN_BASE_PROPERTIES,
            required: ['name', 'type'],
            additionalProperties: false,
          },
        },
      },
      required: ['projectId', 'table', 'columns'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const table = requireNonEmptyString(args, 'table', 256);
      assertExistingTableName(table);
      const raw = args.columns;
      if (
        !Array.isArray(raw) ||
        raw.length === 0 ||
        raw.length > MAX_COLUMNS_BATCH
      ) {
        throw new BadRequestException(
          `"columns" phải là mảng từ 1 đến ${MAX_COLUMNS_BATCH} cột.`,
        );
      }
      const validated: RuntimeAddColumnDto[] = [];
      const seen = new Set<string>();
      for (const col of raw) {
        const dto = await validateDto(RuntimeAddColumnDto, col);
        const key = dto.name.toLowerCase();
        if (seen.has(key)) {
          throw new BadRequestException(
            `Trùng tên cột trong yêu cầu: "${dto.name}".`,
          );
        }
        if (
          dto.notNull &&
          (dto.defaultValue === undefined || dto.defaultValue === null)
        ) {
          throw new BadRequestException(
            `Cột NOT NULL "${dto.name}" bắt buộc có defaultValue khác null.`,
          );
        }
        seen.add(key);
        validated.push(dto);
      }
      for (const dto of validated) {
        await deps.runtimeDataEdit.addColumn(
          ctx.projectId,
          table,
          dto,
          ctx.user,
        );
      }
      return {
        table,
        added: validated.map((col) => col.name),
        count: validated.length,
      };
    },
  },
  {
    name: 'insert_runtime_rows',
    scope: 'write',
    description: `Chèn một hoặc nhiều dòng vào bảng dữ liệu runtime (tối đa ${MAX_ROWS_BATCH} dòng mỗi lần). Mỗi phần tử trong rows là object ánh xạ tên cột -> giá trị (string, number, boolean hoặc null). Không ghi được cột secret (*_hash) hoặc generated.`,
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        table: {
          type: 'string',
          minLength: 1,
          maxLength: 256,
          description: 'Tên bảng runtime đã tồn tại.',
        },
        rows: {
          type: 'array',
          minItems: 1,
          maxItems: MAX_ROWS_BATCH,
          items: {
            type: 'object',
            additionalProperties: {
              type: ['string', 'number', 'boolean', 'null'],
            },
          },
        },
      },
      required: ['projectId', 'table', 'rows'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const table = requireNonEmptyString(args, 'table', 256);
      assertExistingTableName(table);
      const raw = args.rows;
      if (
        !Array.isArray(raw) ||
        raw.length === 0 ||
        raw.length > MAX_ROWS_BATCH
      ) {
        throw new BadRequestException(
          `"rows" phải là mảng từ 1 đến ${MAX_ROWS_BATCH} dòng.`,
        );
      }
      const validated: RuntimeRowValuesDto[] = [];
      for (const row of raw) {
        if (!isPlainObject(row)) {
          throw new BadRequestException(
            'Mỗi phần tử trong "rows" phải là object.',
          );
        }
        validated.push(await validateDto(RuntimeRowValuesDto, { values: row }));
      }
      const rowIds: number[] = [];
      for (const dto of validated) {
        const res = await deps.runtimeDataEdit.insertRow(
          ctx.projectId,
          table,
          dto,
          ctx.user,
        );
        rowIds.push(res.rowId);
      }
      return { table, inserted: rowIds.length, rowIds };
    },
  },
  {
    name: 'delete_runtime_rows',
    scope: 'write',
    description: `Xóa dòng khỏi bảng dữ liệu runtime theo rowid (tối đa ${MAX_ROWS_BATCH} dòng mỗi lần). Không hoàn tác được.`,
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        table: { type: 'string', minLength: 1, maxLength: 256 },
        rowIds: {
          type: 'array',
          minItems: 1,
          maxItems: MAX_ROWS_BATCH,
          items: { type: 'integer', minimum: 1 },
        },
      },
      required: ['projectId', 'table', 'rowIds'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const table = requireNonEmptyString(args, 'table', 256);
      assertExistingTableName(table);
      const rowIds = args.rowIds;
      if (
        !Array.isArray(rowIds) ||
        !rowIds.length ||
        rowIds.length > MAX_ROWS_BATCH ||
        !rowIds.every((id) => Number.isSafeInteger(id) && Number(id) > 0)
      )
        throw new BadRequestException(
          `"rowIds" phải là mảng 1–${MAX_ROWS_BATCH} số nguyên dương.`,
        );
      const info = await deps.runtimeData.info(ctx.projectId);
      const wanted = table.toLowerCase();
      if (!info.tables.some((item) => item.name.toLowerCase() === wanted))
        throw new NotFoundException(`Không tìm thấy bảng runtime "${table}".`);
      const deleted: number[] = [];
      const notFound: number[] = [];
      for (const rowId of rowIds as number[]) {
        try {
          await deps.runtimeDataEdit.deleteRow(
            ctx.projectId,
            table,
            rowId,
            ctx.user,
          );
          deleted.push(rowId);
        } catch (error) {
          if (!(error instanceof NotFoundException)) throw error;
          notFound.push(rowId);
        }
      }
      return { table, deleted, notFound };
    },
  },
];
