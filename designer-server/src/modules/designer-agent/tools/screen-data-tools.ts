import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  GLOSSARY_MAX_TERMS,
  setValueAtPath,
} from '../../../common/localization/widget-localization';
import type { DatabaseType } from '../../database-connections/database-connections.constants';
import {
  SQL_GUARD_MESSAGES,
  checkReadOnlySql,
} from '../../database-connections/query/sql-guard';
import {
  WIDGET_LIMIT,
  databaseConnections,
  databaseSchema,
  findConnection,
  projectScreens,
  screenName,
} from './agent-tool-data';
import type { AgentTool } from './agent-tool.types';
import {
  DATA_TABLE_DEFAULT_MAX_ROWS,
  DATA_TABLE_MAX_ROWS,
  closeTables,
  dataTableConfig,
  findDatabaseTable,
  selectAllSql,
  tableLabel,
  type AgentDatabase,
} from './data-table';
import { MAX_NEW_TERMS, planTranslation } from './glossary';
import { oneOf, optNumber, optString, reqString, stringList } from './tool-args';

/** Tools for new screens, database tables and translation. */
export const SCREEN_DATA_TOOLS: AgentTool[] = [
  {
    name: 'create_screen',
    kind: 'propose',
    description:
      'Add an empty screen to the project, created when the proposal is applied; only when the user asks. type = PAGE (default) or POPUP for a dialog. The name keeps letters, digits and "_" and cannot start with a digit (fixed automatically). Returns its id for set_navigation (OPEN_POPUP for a POPUP screen).',
    args: '{name,type?:"PAGE"|"POPUP"}',
    async run(args, context) {
      const requested = reqString(args, 'name', 150);
      const screenType = oneOf(args, 'type', ['PAGE', 'POPUP'] as const, 'PAGE');
      const name = screenName(requested);
      if (!name)
        throw new BadRequestException(
          `Tên màn hình "${requested}" không có chữ hoặc số.`,
        );
      if (context.draft.screenOperations.length >= 20)
        throw new BadRequestException('Tối đa 20 màn hình mới mỗi đề xuất.');
      const existing = (await projectScreens(context)).find(
        (screen) => screen.name.trim().toLowerCase() === name.toLowerCase(),
      );
      if (existing)
        throw new BadRequestException(
          `Đã có màn hình "${existing.name}" (${existing.id}); dùng nó, không tạo lại.`,
        );
      const screenId = randomUUID();
      context.draft.screenOperations.push({
        type: 'CREATE_SCREEN',
        screenId,
        name,
        ...(screenType === 'POPUP' ? { screenType } : {}),
      });
      return {
        id: screenId,
        name,
        ...(name !== requested.trim()
          ? { renamed: `${requested} → ${name}` }
          : {}),
      };
    },
  },
  {
    name: 'list_database_connections',
    kind: 'read',
    description:
      'Database connections of the project (sources of DATA_TABLE rows).',
    args: '{}',
    async run(_args, context) {
      return (await databaseConnections(context)).map((item) => ({
        id: item.id,
        name: item.name,
        type: item.type,
        database: item.databaseName,
      }));
    },
  },
  {
    name: 'read_database_schema',
    kind: 'read',
    description:
      'Tables and views of a database connection with their columns; query filters table names. Use the exact names it returns.',
    args: '{connection?,query?}',
    async run(args, context) {
      const connection = findConnection(
        await databaseConnections(context),
        optString(args, 'connection', 200),
      );
      const schema = await databaseSchema(context, connection);
      const words = (optString(args, 'query', 200) ?? '')
        .toLowerCase()
        .split(/[\s,]+/)
        .filter(Boolean);
      const tables = words.length
        ? schema.tables.filter((table) =>
            words.some((word) => table.name.toLowerCase().includes(word)),
          )
        : schema.tables;
      return {
        connection: connection.name,
        total: tables.length,
        tables: tables.slice(0, 60).map((table) => ({
          table: tableLabel(table),
          kind: table.kind,
          columns: table.columns
            .slice(0, 40)
            .map((column) => `${column.name} ${column.dataType}`)
            .join(', '),
        })),
        ...(schema.truncated ? { note: 'Schema có thể chưa đủ cột.' } : {}),
      };
    },
  },
  {
    name: 'set_data_table',
    kind: 'propose',
    description: `Fill a DATA_TABLE widget with rows of a database connection: table = exact table name from read_database_schema (runs SELECT * FROM it), or query = the user's own read-only SELECT. One DATA_TABLE per table. Runs the query once to load columns and preview rows. maxRows ≤ ${DATA_TABLE_MAX_ROWS} (default ${DATA_TABLE_DEFAULT_MAX_ROWS}; "all rows" = ${DATA_TABLE_MAX_ROWS}).`,
    args: '{widgetId,connection?,table?,query?,title?,maxRows?}',
    async run(args, context) {
      const widget = context.draft.widget(reqString(args, 'widgetId', 200));
      if (widget.type.toUpperCase() !== 'DATA_TABLE')
        throw new BadRequestException(
          `${widget.name} (${widget.type}) không phải DATA_TABLE; thêm DATA_TABLE bằng add_widgets trước.`,
        );
      const connection = findConnection(
        await databaseConnections(context),
        optString(args, 'connection', 200),
      );
      const tableRef = optString(args, 'table', 300);
      const query = optString(args, 'query', 20000);
      if (Boolean(tableRef) === Boolean(query))
        throw new BadRequestException(
          'Cần đúng một trong "table" hoặc "query".',
        );
      let sql: string;
      let title = optString(args, 'title', 200);
      if (tableRef) {
        const schema = await databaseSchema(context, connection);
        const { table, candidates } = findDatabaseTable(
          schema.tables,
          tableRef,
        );
        if (!table) {
          const close = candidates.length
            ? candidates.map(tableLabel)
            : closeTables(schema.tables, tableRef);
          throw new BadRequestException(
            `${candidates.length ? `Có ${candidates.length} bảng tên` : 'Không có bảng'} "${tableRef}" trong ${connection.name}.${close.length ? ` Bảng gần giống: ${close.join(', ')}.` : ''} Hỏi người dùng; không tự chọn bảng khác.`,
          );
        }
        sql = selectAllSql(table, connection.type);
        title ??= tableLabel(table);
      } else {
        sql = query!.trim();
        const checked = checkReadOnlySql(sql, connection.type as DatabaseType);
        if (!checked.ok)
          throw new BadRequestException(
            `Câu SQL bị từ chối: ${SQL_GUARD_MESSAGES[checked.reason]}${checked.detail ? ` (${checked.detail})` : ''}. Bảng chỉ chạy được một câu SELECT chỉ đọc.`,
          );
      }
      const maxRows = Math.round(
        optNumber(args, 'maxRows', { min: 1, max: DATA_TABLE_MAX_ROWS }) ??
          DATA_TABLE_DEFAULT_MAX_ROWS,
      );
      let result: Awaited<ReturnType<AgentDatabase['query']>> | undefined;
      let previewError: string | undefined;
      if (context.database) {
        result = await context.database.query(connection.id, sql, maxRows);
        if (!result.success) {
          previewError = [result.message, result.detail]
            .filter(Boolean)
            .join(': ');
          // Query refused by the database (wrong column, syntax): fix it, keep nothing.
          if (query)
            throw new BadRequestException(
              `Database không chạy được câu SQL: ${previewError}`,
            );
          result = undefined;
        }
      } else previewError = 'Không chạy thử được truy vấn trên máy chủ này.';
      widget.config = {
        ...(widget.config ?? {}),
        ...dataTableConfig({
          connectionId: connection.id,
          sql,
          maxRows,
          title,
          result,
        }),
      };
      return {
        widget: widget.name,
        connection: connection.name,
        query: sql,
        ...(result
          ? {
              columns: result.columns.slice(0, 30).map((column) => column.name),
              previewRows: Math.min(result.rows.length, 20),
            }
          : { previewError }),
      };
    },
  },
  {
    name: 'translate_screen',
    kind: 'propose',
    description: `Translate widget texts (default: selection, else the whole screen) through the project glossary: each text becomes {t.key} (a term with the same text is reused, else a new key), and terms get AI texts for the project languages they lack; texts already in the glossary are kept. locales = some project languages (default: all). Up to ${MAX_NEW_TERMS} new keys per call; call again for the rest. Texts with {…} placeholders and units are left alone.`,
    args: '{ids?,locales?}',
    async run(args, context) {
      const ids = stringList(args, 'ids', WIDGET_LIMIT);
      const chosen = ids.length ? ids : context.selection;
      const languages = await context.prisma.projectLanguage.findMany({
        where: { projectId: context.draft.screen.projectId },
        select: { locale: true, isDefault: true },
      });
      const defaultLocale = languages.find((item) => item.isDefault)?.locale;
      if (!defaultLocale)
        throw new BadRequestException(
          'Dự án chưa có ngôn ngữ gốc; người dùng thiết lập ngôn ngữ ở mục Đa ngôn ngữ trước.',
        );
      const others = languages
        .filter((item) => !item.isDefault)
        .map((item) => item.locale);
      const requested = stringList(args, 'locales', 50);
      const unknown = requested.filter(
        (locale) =>
          !languages.some(
            (item) => item.locale.toLowerCase() === locale.toLowerCase(),
          ),
      );
      if (unknown.length)
        throw new BadRequestException(
          `Dự án chưa có ngôn ngữ ${unknown.join(', ')} (đang có: ${languages.map((item) => item.locale).join(', ')}). Người dùng thêm ngôn ngữ ở mục Đa ngôn ngữ trước; không tự thêm.`,
        );
      const targetLocales = requested.length
        ? others.filter((locale) =>
            requested.some(
              (item) => item.toLowerCase() === locale.toLowerCase(),
            ),
          )
        : others;
      if (!targetLocales.length)
        throw new BadRequestException(
          `Dự án chỉ có ngôn ngữ gốc ${defaultLocale}; người dùng thêm ngôn ngữ cần dịch ở mục Đa ngôn ngữ trước.`,
        );

      const stored = await context.prisma.projectGlossaryTerm.findMany({
        where: { projectId: context.draft.screen.projectId },
        select: { key: true, texts: true },
      });
      // Terms of this request (earlier calls) on top of the stored glossary.
      const terms = new Map(
        stored.map((term) => [term.key, term.texts as Record<string, string>]),
      );
      for (const operation of context.draft.glossaryOperations)
        terms.set(operation.key, {
          ...operation.texts,
          ...(terms.get(operation.key) ?? {}),
        });
      const room = GLOSSARY_MAX_TERMS - terms.size;
      const widgets = chosen.length
        ? chosen.map((id) => context.draft.widget(id))
        : context.draft.widgets;
      const plan = planTranslation({
        widgets,
        terms: [...terms].map(([key, texts]) => ({ key, texts })),
        defaultLocale,
        targetLocales,
        maxNewTerms: Math.max(0, Math.min(MAX_NEW_TERMS, room)),
      });

      for (const { widgetId, property, key } of plan.replacements) {
        const widget = context.draft.widgets.find(
          (item) => item.id === widgetId,
        )!;
        const config = structuredClone(widget.config ?? {});
        setValueAtPath(config, property, `{t.${key}}`);
        widget.config = config;
      }

      // One AI pass per language, only for the keys that lack it.
      const translated = new Map<string, Record<string, string>>();
      let untranslated = 0;
      let translateError: string | undefined;
      for (const locale of targetLocales) {
        const items = [...plan.fill]
          .filter(([, item]) => item.locales.includes(locale))
          .map(([key, item]) => ({ key, source: item.source }));
        if (!items.length) continue;
        let texts = new Map<string, string>();
        if (context.translate)
          try {
            texts = await context.translate(items, locale);
          } catch (error) {
            translateError =
              error instanceof Error ? error.message : 'AI dịch lỗi';
          }
        else translateError = 'Máy chủ không có AI dịch.';
        for (const item of items) {
          const text = texts.get(item.key)?.trim();
          if (!text) {
            untranslated += 1;
            continue;
          }
          translated.set(item.key, {
            ...(translated.get(item.key) ?? {}),
            [locale]: text,
          });
        }
      }

      const operations = context.draft.glossaryOperations;
      const record = (
        key: string,
        texts: Record<string, string>,
        isNew: boolean,
      ) => {
        const existing = operations.find((item) => item.key === key);
        if (existing) Object.assign(existing.texts, texts);
        else operations.push({ key, texts: { ...texts }, isNew });
      };
      for (const [key, source] of plan.newTerms)
        record(key, { [defaultLocale]: source, ...translated.get(key) }, true);
      for (const [key, texts] of translated)
        if (!plan.newTerms.has(key))
          record(key, texts, !stored.some((term) => term.key === key));

      return {
        locales: targetLocales,
        converted: plan.replacements.length,
        newKeys: plan.newTerms.size,
        reusedKeys: plan.reused,
        translatedTexts: [...translated.values()].reduce(
          (sum, texts) => sum + Object.keys(texts).length,
          0,
        ),
        ...(untranslated ? { untranslated } : {}),
        ...(translateError ? { translateError } : {}),
        ...(plan.remaining
          ? {
              remaining: plan.remaining,
              note:
                room <= MAX_NEW_TERMS
                  ? `Từ điển đã gần đầy (tối đa ${GLOSSARY_MAX_TERMS} khóa).`
                  : 'Còn chữ chưa đổi: gọi lại translate_screen.',
            }
          : {}),
        ...(plan.unknownKeys.length
          ? { unknownKeys: plan.unknownKeys.slice(0, 20) }
          : {}),
        ...(plan.skipped.length
          ? {
              skipped: plan.skipped.length,
              skippedSample: plan.skipped.slice(0, 10),
            }
          : {}),
      };
    },
  },
];
