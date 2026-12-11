import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  PROJECT_CONFIG_TOOLS,
  type ConfigTool,
  type ConfigToolContext,
  type ConfigToolDeps,
} from './index';

const PROJECT_ID = '11111111-1111-4111-8111-111111111111';
const DS_ID = '22222222-2222-4222-8222-222222222222';
const TAG_A_ID = '33333333-3333-4333-8333-333333333333';
const TAG_B_ID = '44444444-4444-4444-8444-444444444444';
const SCREEN_ID = '55555555-5555-4555-8555-555555555555';
const GROUP_ID = '66666666-6666-4666-8666-666666666666';
const CONN_ID = '77777777-7777-4777-8777-777777777777';
const SCRIPT_ID = '88888888-8888-4888-8888-888888888888';

const ctx: ConfigToolContext = {
  projectId: PROJECT_ID,
  tokenId: 'tok-1',
  user: {
    id: 'user-1',
    username: 'engineer',
    role: 'ENGINEER',
    sessionId: 'sess-1',
  },
};

function tool(name: string): ConfigTool {
  const found = PROJECT_CONFIG_TOOLS.find((item) => item.name === name);
  if (!found) throw new Error(`Tool not found: ${name}`);
  return found;
}

function makeDeps(): ConfigToolDeps {
  return {
    prisma: {
      project: { findUnique: jest.fn() },
      tag: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      screen: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
      },
      screenGroup: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      widget: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      eventHandler: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      datasource: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      projectCodeAsset: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      projectLanguage: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      projectGlossaryTerm: {
        count: jest.fn().mockResolvedValue(0),
      },
      tagAlarm: {
        count: jest.fn().mockResolvedValue(0),
      },
      projectDatabaseConnection: {
        count: jest.fn().mockResolvedValue(0),
      },
    } as unknown as ConfigToolDeps['prisma'],
    datasources: {
      findOne: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      testConnection: jest.fn(),
      usage: jest.fn(),
      remove: jest.fn(),
    } as unknown as ConfigToolDeps['datasources'],
    variables: {
      list: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
    } as unknown as ConfigToolDeps['variables'],
    alarms: {
      tagMonitoring: jest.fn(),
      saveTagMonitoring: jest.fn(),
    } as unknown as ConfigToolDeps['alarms'],
    projects: {
      findOne: jest.fn(),
      update: jest.fn(),
    } as unknown as ConfigToolDeps['projects'],
    runtimePorts: {
      get: jest.fn(),
      set: jest.fn(),
    } as unknown as ConfigToolDeps['runtimePorts'],
    screens: {
      update: jest.fn(),
    } as unknown as ConfigToolDeps['screens'],
    screenGroups: {
      list: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
      saveLayout: jest.fn(),
    } as unknown as ConfigToolDeps['screenGroups'],
    localization: {
      getLanguages: jest.fn(),
      putLanguages: jest.fn(),
      getGlossary: jest.fn(),
      putGlossary: jest.fn(),
      translateGlossary: jest.fn(),
    } as unknown as ConfigToolDeps['localization'],
    databaseConnections: {
      create: jest.fn(),
      update: jest.fn(),
      testSaved: jest.fn(),
    } as unknown as ConfigToolDeps['databaseConnections'],
    databaseQueries: {
      execute: jest.fn(),
    } as unknown as ConfigToolDeps['databaseQueries'],
    tagReplace: {
      replace: jest.fn(),
    } as unknown as ConfigToolDeps['tagReplace'],
    runtimeData: {
      info: jest.fn(),
    } as unknown as ConfigToolDeps['runtimeData'],
    runtimeDataEdit: {
      createTable: jest.fn(),
      addColumn: jest.fn(),
      insertRow: jest.fn(),
    } as unknown as ConfigToolDeps['runtimeDataEdit'],
  };
}

describe('PROJECT_CONFIG_TOOLS', () => {
  describe('registry invariants', () => {
    it('exports 39 unique tools requiring projectId uuid and excludes forbidden operations', () => {
      const names = PROJECT_CONFIG_TOOLS.map((t) => t.name);
      expect(names).toHaveLength(39);
      expect(new Set(names).size).toBe(39);

      for (const item of PROJECT_CONFIG_TOOLS) {
        expect(['read', 'write']).toContain(item.scope);
        const schema = item.inputSchema as {
          required?: string[];
          properties?: Record<string, { type?: string; format?: string }>;
        };
        expect(schema.required).toContain('projectId');
        expect(schema.properties?.projectId).toMatchObject({
          type: 'string',
          format: 'uuid',
        });
      }

      const forbidden = [
        'publish_project',
        'publish',
        'delete_screen',
        'write_tag',
        'drop_runtime_table',
        'delete_runtime_table',
      ];
      for (const bad of forbidden) {
        expect(names).not.toContain(bad);
      }
    });
  });

  describe('datasource tools & secret masking', () => {
    it('masks passwords, tokens, authorization headers and sensitive formFields in get_datasource', async () => {
      const deps = makeDeps();
      (deps.datasources.findOne as jest.Mock).mockResolvedValue({
        id: DS_ID,
        name: 'MES API',
        type: 'HTTP_API',
        config: {
          url: 'https://mes.local/api',
          method: 'POST',
          username: 'operator',
          password: 'super-secret-password',
          authentication: {
            type: 'username',
            username: 'opc-user',
            password: 'opc-password',
            apiKey: 'ak-12345',
          },
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer live-token-value',
            'X-API-Key': 'raw-key',
          },
          formFields: [
            { key: 'user', value: 'admin', enabled: true },
            { key: 'client_secret', value: 'top-secret', enabled: true },
          ],
        },
      });

      const result = (await tool('get_datasource').run(
        ctx,
        { projectId: PROJECT_ID, datasourceId: DS_ID },
        deps,
      )) as { config: Record<string, any> };

      expect(result.config.url).toBe('https://mes.local/api');
      expect(result.config.username).toBe('operator');
      expect(result.config.password).toBe('***');
      expect(result.config.authentication).toEqual({
        type: 'username',
        username: 'opc-user',
        password: '***',
        apiKey: '***',
      });
      expect(result.config.headers).toEqual({
        'Content-Type': 'application/json',
        Authorization: '***',
        'X-API-Key': '***',
      });
      expect(result.config.formFields).toEqual([
        { key: 'user', value: 'admin', enabled: true },
        { key: 'client_secret', value: '***', enabled: true },
      ]);
      expect(JSON.stringify(result)).not.toContain('super-secret-password');
      expect(JSON.stringify(result)).not.toContain('live-token-value');
      expect(JSON.stringify(result)).not.toContain('top-secret');
    });

    it('refuses delete_datasource when tags still use it and never passes force=true', async () => {
      const deps = makeDeps();
      (deps.datasources.usage as jest.Mock).mockResolvedValue({
        datasourceId: DS_ID,
        name: 'PLC Line 1',
        tagCount: 3,
        bindingCount: 5,
        projects: [
          { id: PROJECT_ID, name: 'Plant', tagCount: 3, bindingCount: 5 },
        ],
      });
      (deps.prisma.tag.findMany as jest.Mock).mockResolvedValue([
        { id: TAG_A_ID, name: 'Temp_1' },
      ]);

      await expect(
        tool('delete_datasource').run(
          ctx,
          { projectId: PROJECT_ID, datasourceId: DS_ID },
          deps,
        ),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(deps.datasources.remove).not.toHaveBeenCalled();

      (deps.datasources.usage as jest.Mock).mockResolvedValue({
        datasourceId: DS_ID,
        name: 'PLC Line 1',
        tagCount: 0,
        bindingCount: 0,
        projects: [],
      });
      (deps.datasources.remove as jest.Mock).mockResolvedValue({
        id: DS_ID,
        config: { password: 'should-be-masked' },
      });

      const deleted = (await tool('delete_datasource').run(
        ctx,
        { projectId: PROJECT_ID, datasourceId: DS_ID },
        deps,
      )) as { config: { password: string } };
      expect(deps.datasources.remove).toHaveBeenCalledWith(
        PROJECT_ID,
        DS_ID,
        false,
      );
      expect(deleted.config.password).toBe('***');
    });
  });

  describe('DTO validation rejection', () => {
    it('rejects invalid CreateDatasourceDto fields and non-whitelisted properties', async () => {
      const deps = makeDeps();

      await expect(
        tool('create_datasource').run(
          ctx,
          {
            projectId: PROJECT_ID,
            externalId: '',
            name: 'PLC',
            type: 'OPC_UA',
          },
          deps,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        tool('create_datasource').run(
          ctx,
          {
            projectId: PROJECT_ID,
            externalId: 'plc-1',
            name: 'PLC',
            type: 'OPC_UA',
            hackerField: true,
          },
          deps,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(deps.datasources.create).not.toHaveBeenCalled();
    });

    it('rejects invalid variable name and dataType before calling service', async () => {
      const deps = makeDeps();

      await expect(
        tool('create_variables').run(
          ctx,
          {
            projectId: PROJECT_ID,
            variables: [{ name: '123bad', dataType: 'NUMBER' }],
          },
          deps,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        tool('create_variables').run(
          ctx,
          {
            projectId: PROJECT_ID,
            variables: [{ name: 'ok_name', dataType: 'INVALID_TYPE' }],
          },
          deps,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(deps.variables.create).not.toHaveBeenCalled();
    });

    it('rejects invalid UpdateProjectDto and UpdateProjectRuntimePortDto inputs', async () => {
      const deps = makeDeps();

      await expect(
        tool('update_project_settings').run(
          ctx,
          { projectId: PROJECT_ID, screenWidth: 0 },
          deps,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        tool('update_project_settings').run(
          ctx,
          { projectId: PROJECT_ID, unknownSetting: 1 },
          deps,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        tool('set_runtime_port').run(
          ctx,
          { projectId: PROJECT_ID, port: 80 },
          deps,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(deps.projects.update).not.toHaveBeenCalled();
      expect(deps.runtimePorts.set).not.toHaveBeenCalled();
    });

    it('rejects invalid TagMonitoringDto and CreateDatabaseConnectionDto inputs', async () => {
      const deps = makeDeps();

      await expect(
        tool('set_tag_monitoring').run(
          ctx,
          {
            projectId: PROJECT_ID,
            tag: 'Temp',
            alarms: [{ kind: 'INVALID', message: 'Bad' }],
          },
          deps,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        tool('create_database_connection').run(
          ctx,
          {
            projectId: PROJECT_ID,
            name: 'MES',
            type: 'POSTGRESQL',
            host: '10.0.0.5',
            port: 5432,
            databaseName: 'mes',
            username: 'reader',
            password: 'secret',
            connectTimeoutMs: 1500, // not divisible by 1000
          },
          deps,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(deps.alarms.saveTagMonitoring).not.toHaveBeenCalled();
      expect(deps.databaseConnections.create).not.toHaveBeenCalled();
    });
  });

  describe('monitoring tools (set_tag_monitoring by tag name)', () => {
    it('resolves tag by name, normalizes history, validates DTO and calls saveTagMonitoring', async () => {
      const deps = makeDeps();
      (deps.prisma.tag.findMany as jest.Mock).mockResolvedValue([
        { id: TAG_A_ID, name: 'Furnace_Temp', datasourceId: DS_ID },
      ]);
      (deps.alarms.saveTagMonitoring as jest.Mock).mockResolvedValue({
        id: TAG_A_ID,
        historyEnabled: true,
        historyDeadband: 0.5,
        alarms: [
          {
            id: 'a-1',
            kind: 'HIHI',
            limit: 1200,
            priority: 1,
            message: 'Nhiệt độ lò quá cao',
            enabled: true,
          },
        ],
      });

      const res = (await tool('set_tag_monitoring').run(
        ctx,
        {
          projectId: PROJECT_ID,
          tag: 'furnace_temp',
          history: { enabled: true, deadband: 0.5 },
          alarms: [
            {
              kind: 'HIHI',
              limit: 1200,
              priority: 1,
              message: 'Nhiệt độ lò quá cao',
            },
          ],
        },
        deps,
      )) as { id: string; tagName: string; historyEnabled: boolean };

      expect(deps.alarms.saveTagMonitoring).toHaveBeenCalledWith(
        PROJECT_ID,
        TAG_A_ID,
        expect.objectContaining({
          historyEnabled: true,
          historyDeadband: 0.5,
          alarms: [
            expect.objectContaining({
              kind: 'HIHI',
              limit: 1200,
              priority: 1,
              message: 'Nhiệt độ lò quá cao',
            }),
          ],
        }),
        { id: 'user-1', name: 'engineer' },
      );
      expect(res.tagName).toBe('Furnace_Temp');
      expect(res.historyEnabled).toBe(true);
    });

    it('supports batch items up to 50 and rejects more than 50', async () => {
      const deps = makeDeps();
      (deps.prisma.tag.findMany as jest.Mock)
        .mockResolvedValueOnce([
          { id: TAG_A_ID, name: 'Temp_1', datasourceId: DS_ID },
        ])
        .mockResolvedValueOnce([
          { id: TAG_B_ID, name: 'Temp_2', datasourceId: DS_ID },
        ]);
      (deps.alarms.saveTagMonitoring as jest.Mock).mockImplementation(
        async (_pid: string, tagId: string) => ({
          id: tagId,
          historyEnabled: true,
          historyDeadband: 0,
          alarms: [],
        }),
      );

      const batchResult = (await tool('set_tag_monitoring').run(
        ctx,
        {
          projectId: PROJECT_ID,
          items: [
            { tag: 'Temp_1', history: true, alarms: [] },
            { tag: 'Temp_2', history: false, alarms: [] },
          ],
        },
        deps,
      )) as { updated: number; items: Array<{ tagName: string }> };

      expect(batchResult.updated).toBe(2);
      expect(batchResult.items.map((i) => i.tagName)).toEqual([
        'Temp_1',
        'Temp_2',
      ]);

      const tooMany = Array.from({ length: 51 }, (_, i) => ({
        tag: `Tag_${i}`,
        alarms: [],
      }));
      await expect(
        tool('set_tag_monitoring').run(
          ctx,
          { projectId: PROJECT_ID, items: tooMany },
          deps,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('upsert_glossary_terms', () => {
    it('adds new terms and updates existing terms without deleting untouched terms or locales', async () => {
      const deps = makeDeps();
      (deps.localization.getLanguages as jest.Mock).mockResolvedValue([
        { locale: 'vi' },
        { locale: 'en' },
      ]);
      (deps.localization.getGlossary as jest.Mock).mockResolvedValue([
        { key: 'common.start', texts: { vi: 'Bắt đầu', en: 'Start' } },
        { key: 'common.stop', texts: { vi: 'Dừng', en: 'Stop' } },
      ]);
      (deps.localization.putGlossary as jest.Mock).mockImplementation(
        async (_pid: string, dto: { terms: unknown[] }) => dto.terms,
      );

      const result = (await tool('upsert_glossary_terms').run(
        ctx,
        {
          projectId: PROJECT_ID,
          terms: [
            { key: 'common.start', texts: { en: 'Run' } },
            {
              key: 'furnace.temp',
              texts: { vi: 'Nhiệt độ lò', en: 'Furnace Temp' },
            },
          ],
        },
        deps,
      )) as {
        added: number;
        updated: number;
        total: number;
        terms: Array<{ key: string; texts: Record<string, string> }>;
      };

      expect(result.added).toBe(1);
      expect(result.updated).toBe(1);
      expect(result.total).toBe(3);
      expect(result.terms).toEqual([
        { key: 'common.start', texts: { vi: 'Bắt đầu', en: 'Run' } },
        { key: 'common.stop', texts: { vi: 'Dừng', en: 'Stop' } },
        {
          key: 'furnace.temp',
          texts: { vi: 'Nhiệt độ lò', en: 'Furnace Temp' },
        },
      ]);
    });

    it('rejects invalid glossary keys', async () => {
      const deps = makeDeps();
      await expect(
        tool('upsert_glossary_terms').run(
          ctx,
          {
            projectId: PROJECT_ID,
            terms: [{ key: '123-invalid key!', texts: { vi: 'Sai' } }],
          },
          deps,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(deps.localization.putGlossary).not.toHaveBeenCalled();
    });
  });

  describe('variables, screen groups, startup screen, tag usages, runtime data & summary', () => {
    it('refuses delete_variable when referenced by a widget binding', async () => {
      const deps = makeDeps();
      (deps.prisma.tag.findMany as jest.Mock).mockResolvedValue([
        { id: TAG_A_ID },
      ]);
      (deps.prisma.screen.findMany as jest.Mock).mockResolvedValue([
        { id: SCREEN_ID, name: 'Overview' },
      ]);
      (deps.prisma.widget.findMany as jest.Mock).mockResolvedValue([
        {
          id: 'w-1',
          name: 'TempGauge',
          type: 'GAUGE',
          screenId: SCREEN_ID,
          config: {},
          bindings: [
            {
              tagId: TAG_A_ID,
              property: 'value',
              bindingType: 'READ',
              config: {},
            },
          ],
          actions: [],
        },
      ]);

      await expect(
        tool('delete_variable').run(
          ctx,
          { projectId: PROJECT_ID, variableId: TAG_A_ID },
          deps,
        ),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(deps.variables.remove).not.toHaveBeenCalled();
    });

    it('refuses delete_screen_group when group still contains screens', async () => {
      const deps = makeDeps();
      (deps.prisma.screen.findMany as jest.Mock).mockResolvedValue([
        { id: SCREEN_ID, name: 'Main' },
      ]);
      (deps.prisma.screenGroup.findMany as jest.Mock).mockResolvedValue([]);

      await expect(
        tool('delete_screen_group').run(
          ctx,
          { projectId: PROJECT_ID, groupId: GROUP_ID },
          deps,
        ),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(deps.screenGroups.remove).not.toHaveBeenCalled();
    });

    it('sets startup screen by name and rejects POPUP screens', async () => {
      const deps = makeDeps();
      (deps.prisma.screen.findMany as jest.Mock).mockResolvedValueOnce([
        { id: SCREEN_ID, name: 'ConfirmDialog', type: 'POPUP' },
      ]);
      await expect(
        tool('set_startup_screen').run(
          ctx,
          { projectId: PROJECT_ID, screen: 'ConfirmDialog' },
          deps,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      (deps.prisma.screen.findMany as jest.Mock).mockResolvedValueOnce([
        { id: SCREEN_ID, name: 'Main', type: 'PAGE' },
      ]);
      (deps.screens.update as jest.Mock).mockResolvedValue({
        id: SCREEN_ID,
        name: 'Main',
        isStartup: true,
      });

      const res = await tool('set_startup_screen').run(
        ctx,
        { projectId: PROJECT_ID, screen: 'Main' },
        deps,
      );
      expect(deps.screens.update).toHaveBeenCalledWith(
        SCREEN_ID,
        expect.objectContaining({ isStartup: true }),
      );
      expect(res).toEqual({ id: SCREEN_ID, name: 'Main', isStartup: true });
    });

    it('replaces tag usages by tag name and queries database through DatabaseQueryService', async () => {
      const deps = makeDeps();
      (deps.prisma.tag.findMany as jest.Mock)
        .mockResolvedValueOnce([
          { id: TAG_A_ID, name: 'OldTag', datasourceId: DS_ID },
        ])
        .mockResolvedValueOnce([
          { id: TAG_B_ID, name: 'NewTag', datasourceId: DS_ID },
        ]);
      (deps.tagReplace.replace as jest.Mock).mockResolvedValue({
        changes: 4,
        handlers: 1,
        screenIds: [SCREEN_ID],
      });

      const replaced = await tool('replace_tag_usages').run(
        ctx,
        { projectId: PROJECT_ID, fromTag: 'OldTag', toTag: 'NewTag' },
        deps,
      );
      expect(deps.tagReplace.replace).toHaveBeenCalledWith(
        PROJECT_ID,
        TAG_A_ID,
        TAG_B_ID,
        { id: 'user-1', name: 'engineer' },
      );
      expect(replaced).toMatchObject({ changes: 4, handlers: 1 });

      (deps.databaseQueries.execute as jest.Mock).mockResolvedValue({
        success: true,
        columns: [{ key: 'id', name: 'id' }],
        rows: [{ id: 1 }],
        rowCount: 1,
        truncated: false,
      });
      await tool('query_database').run(
        ctx,
        {
          projectId: PROJECT_ID,
          connectionId: CONN_ID,
          query: 'SELECT id FROM batches',
          maxRows: 50,
        },
        deps,
      );
      expect(deps.databaseQueries.execute).toHaveBeenCalledWith({
        projectId: PROJECT_ID,
        connectionId: CONN_ID,
        sql: 'SELECT id FROM batches',
        maxRows: 50,
        includeDetail: true,
      });
    });

    it('inserts runtime rows and builds get_project_summary with exported script functions', async () => {
      const deps = makeDeps();
      (deps.runtimeDataEdit.insertRow as jest.Mock)
        .mockResolvedValueOnce({ rowId: 1 })
        .mockResolvedValueOnce({ rowId: 2 });

      const inserted = await tool('insert_runtime_rows').run(
        ctx,
        {
          projectId: PROJECT_ID,
          table: 'recipes',
          rows: [
            { name: 'Alloy A', temp: 720 },
            { name: 'Alloy B', temp: 750 },
          ],
        },
        deps,
      );
      expect(inserted).toEqual({
        table: 'recipes',
        inserted: 2,
        rowIds: [1, 2],
      });

      (deps.prisma.project.findUnique as jest.Mock).mockResolvedValue({
        id: PROJECT_ID,
        code: 'PRJ-001',
        name: 'Casting Line',
        description: 'Line 1',
        status: 'STOPPED',
        screenWidth: 1920,
        screenHeight: 1080,
        screenTheme: 'dark',
        screenBackground: '#0f172a',
        runtimeSimulation: true,
        runtimePort: 9001,
        publishedAt: null,
        archivedAt: null,
        startupScriptId: SCRIPT_ID,
        startupFunction: 'initLine',
      });
      (deps.prisma.screenGroup.findMany as jest.Mock).mockResolvedValue([
        { id: GROUP_ID, name: 'Production', parentId: null, sortOrder: 1 },
      ]);
      (deps.prisma.screen.findMany as jest.Mock).mockResolvedValue([
        {
          id: SCREEN_ID,
          name: 'Main',
          type: 'PAGE',
          isStartup: true,
          groupId: GROUP_ID,
          sortOrder: 1,
        },
      ]);
      (deps.prisma.datasource.findMany as jest.Mock).mockResolvedValue([
        {
          id: DS_ID,
          name: 'PLC 1',
          type: 'MODBUS_TCP',
          status: 'ACTIVE',
          _count: { tags: 12 },
        },
        {
          id: 'ds-int',
          name: 'Internal variables',
          type: 'INTERNAL',
          status: 'ACTIVE',
          _count: { tags: 5 },
        },
      ]);
      (deps.prisma.projectCodeAsset.findMany as jest.Mock).mockResolvedValue([
        {
          id: SCRIPT_ID,
          name: 'startup.js',
          kind: 'SCRIPT',
          source:
            'export function initLine() {}\nexport async function sync() {}',
        },
      ]);
      (deps.prisma.projectLanguage.findMany as jest.Mock).mockResolvedValue([
        { locale: 'vi', displayName: 'Tiếng Việt', isDefault: true },
        { locale: 'en', displayName: 'English', isDefault: false },
      ]);
      (deps.prisma.projectGlossaryTerm.count as jest.Mock).mockResolvedValue(8);
      (deps.prisma.tagAlarm.count as jest.Mock)
        .mockResolvedValueOnce(4)
        .mockResolvedValueOnce(3);
      (deps.prisma.tag.count as jest.Mock).mockResolvedValue(6);
      (
        deps.prisma.projectDatabaseConnection.count as jest.Mock
      ).mockResolvedValue(1);

      const summary = (await tool('get_project_summary').run(
        ctx,
        { projectId: PROJECT_ID },
        deps,
      )) as Record<string, any>;

      expect(summary.name).toBe('Casting Line');
      expect(summary.startupScreen).toEqual({ id: SCREEN_ID, name: 'Main' });
      expect(summary.startupScript).toEqual({
        scriptId: SCRIPT_ID,
        scriptName: 'startup.js',
        function: 'initLine',
      });
      expect(summary.tagCount).toBe(12);
      expect(summary.variableCount).toBe(5);
      expect(summary.scripts).toEqual([
        { id: SCRIPT_ID, name: 'startup.js', functions: ['initLine', 'sync'] },
      ]);
      expect(summary.monitoring).toEqual({
        alarmCount: 4,
        enabledAlarmCount: 3,
        historizedTagCount: 6,
      });
    });
  });
});
