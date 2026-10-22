import { runTool } from './agent-tools';
import { findDatabaseTable, selectAllSql } from './data-table';
import {
  DB_CONNECTION_ID,
  fakePrisma,
  workspace,
} from './testing/agent-fixtures';

const TABLES = [
  { schema: 'public', name: 'A', kind: 'TABLE' as const, columns: [] },
  { schema: 'public', name: 'b', kind: 'TABLE' as const, columns: [] },
  { schema: 'report', name: 'C', kind: 'VIEW' as const, columns: [] },
  { schema: 'report', name: 'b', kind: 'TABLE' as const, columns: [] },
];

const table = (id: string, name: string) => ({
  id,
  name,
  type: 'DATA_TABLE',
  position: { x: 0, y: 0, width: 640, height: 320, rotation: 0, zIndex: 0 },
  visible: true,
  locked: false,
  config: {},
  bindings: [],
  actions: [],
});

function setup() {
  const result = workspace(
    [table('ta', 'Bảng A'), table('tb', 'Bảng B'), table('tc', 'Bảng C')],
    fakePrisma([]),
  );
  const query = jest.fn(async (_connection: string, sql: string) =>
    sql.includes('broken')
      ? {
          success: false,
          columns: [],
          rows: [],
          message: 'The database could not run the query',
          detail: 'column "broken" does not exist',
        }
      : {
          success: true,
          columns: [
            { key: 'id', name: 'id', type: 'number' },
            { key: 'name', name: 'name', type: 'string' },
          ],
          rows: Array.from({ length: 30 }, (_, index) => ({
            id: index,
            name: `row ${index}`,
          })),
        },
  );
  result.tools.database = {
    schema: jest.fn(async () => ({
      success: true,
      tables: TABLES,
      truncated: false,
    })),
    query,
  };
  result.tools.explicitTags = true;
  return { ...result, query };
}

describe('database tables of the agent', () => {
  it('finds tables by name and quotes SELECT * per database type', () => {
    expect(findDatabaseTable(TABLES, 'a').table?.name).toBe('A');
    // The default schema wins over another schema with the same name.
    expect(findDatabaseTable(TABLES, 'b').table?.schema).toBe('public');
    expect(findDatabaseTable(TABLES, 'report.b').table?.schema).toBe('report');
    expect(findDatabaseTable(TABLES, 'x').table).toBeUndefined();
    expect(selectAllSql(TABLES[0], 'POSTGRESQL')).toBe(
      'SELECT * FROM "public"."A"',
    );
    expect(selectAllSql(TABLES[0], 'MYSQL')).toBe('SELECT * FROM `public`.`A`');
    expect(selectAllSql(TABLES[2], 'SQL_SERVER')).toBe(
      'SELECT * FROM [report].[C]',
    );
  });

  it('fills one DATA_TABLE per table with SELECT *, columns and preview rows', async () => {
    const { draft, tools, query } = setup();
    for (const [widgetId, name] of [
      ['Bảng A', 'A'],
      ['Bảng B', 'B'],
      ['Bảng C', 'c'],
    ])
      await runTool(
        'set_data_table',
        { widgetId, table: name, maxRows: 500 },
        tools,
      );
    expect(query.mock.calls.map((call) => call[1])).toEqual([
      'SELECT * FROM "public"."A"',
      'SELECT * FROM "public"."b"',
      'SELECT * FROM "report"."C"',
    ]);
    const config = draft.widget('ta').config!;
    expect(config).toMatchObject({
      title: 'A',
      dataConnectionId: DB_CONNECTION_ID,
      dataQuery: 'SELECT * FROM "public"."A"',
      dataMaxRows: 500,
      dataColumns: [
        { key: 'id', label: 'id', visible: true, align: 'right' },
        { key: 'name', label: 'name', visible: true, align: 'left' },
      ],
    });
    expect((config.dataPreview as { rows: unknown[] }).rows).toHaveLength(20);
    expect(draft.widget('tc').config?.title).toBe('report.C');
  });

  it('refuses unknown tables, write SQL and SQL the database rejects', async () => {
    const { draft, tools } = setup();
    await expect(
      runTool('set_data_table', { widgetId: 'ta', table: 'orders' }, tools),
    ).rejects.toThrow('Không có bảng "orders"');
    await expect(
      runTool(
        'set_data_table',
        { widgetId: 'ta', query: 'DELETE FROM A' },
        tools,
      ),
    ).rejects.toThrow('Câu SQL bị từ chối');
    await expect(
      runTool(
        'set_data_table',
        { widgetId: 'ta', query: 'SELECT broken FROM A' },
        tools,
      ),
    ).rejects.toThrow('does not exist');
    expect(draft.widget('ta').config).toEqual({});

    await runTool(
      'set_data_table',
      { widgetId: 'ta', query: 'SELECT id, name FROM "A" WHERE id > 3;' },
      tools,
    );
    expect(draft.widget('ta').config?.dataQuery).toBe(
      'SELECT id, name FROM "A" WHERE id > 3;',
    );
  });

  it('lists connections and filters the schema by table words', async () => {
    const { tools } = setup();
    await expect(
      runTool('list_database_connections', {}, tools),
    ).resolves.toEqual([
      {
        id: DB_CONNECTION_ID,
        name: 'MES',
        type: 'POSTGRESQL',
        database: 'mes',
      },
    ]);
    const schema = (await runTool(
      'read_database_schema',
      { query: 'c' },
      tools,
    )) as { tables: { table: string }[] };
    expect(schema.tables.map((item) => item.table)).toEqual(['report.C']);
  });
});
