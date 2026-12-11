import { Injectable } from '@nestjs/common';
import { ProjectPermission } from '../../../common/enums/project-permission.enum';
import type { ProjectChangeScope } from '../../../common/realtime/project-changes';
import {
  PROJECT_CONFIG_TOOLS,
  ProjectConfigToolsDeps,
  type ConfigTool,
} from '../project-config-tools';
import type { McpProjectTool, McpProjectToolGroup } from './project-tool.types';

/** Tools whose REST routes require project ADMIN. */
const ADMIN_TOOLS = new Set([
  'update_project_settings',
  'set_runtime_port',
  'create_database_connection',
  'update_database_connection',
  'test_database_connection',
  'list_runtime_tables',
  'create_runtime_table',
  'add_runtime_columns',
  'insert_runtime_rows',
  'delete_runtime_rows',
  'delete_database_connection',
]);

/** Read tools whose REST routes still require EDIT (they reach external systems). */
const EDIT_READ_TOOLS = new Set(['query_database', 'test_datasource']);

const CHANGE_SCOPES: Record<string, readonly ProjectChangeScope[]> = {
  create_datasource: ['datasources'],
  update_datasource: ['datasources'],
  delete_datasource: ['datasources', 'tags'],
  create_variables: ['tags'],
  update_variable: ['tags'],
  delete_variable: ['tags'],
  set_tag_monitoring: ['tags'],
  update_project_settings: ['project'],
  set_runtime_port: ['project'],
  set_startup_screen: ['screens'],
  create_screen_group: ['screens'],
  update_screen_group: ['screens'],
  delete_screen_group: ['screens'],
  set_screen_layout: ['screens'],
  set_languages: ['localization'],
  upsert_glossary_terms: ['localization'],
  translate_glossary: ['localization'],
  delete_glossary_terms: ['localization'],
  create_database_connection: ['database-connections'],
  update_database_connection: ['database-connections'],
  delete_database_connection: ['database-connections'],
  replace_tag_usages: ['tags', 'screens', 'design'],
};

/** Tools that remove data: clients may ask the user before calling them. */
const DESTRUCTIVE_TOOLS = new Set([
  'delete_datasource',
  'delete_variable',
  'delete_screen_group',
  'delete_glossary_terms',
  'delete_database_connection',
  'delete_runtime_rows',
]);

function permissionOf(tool: ConfigTool): ProjectPermission {
  if (ADMIN_TOOLS.has(tool.name)) return ProjectPermission.ADMIN;
  if (tool.scope === 'write' || EDIT_READ_TOOLS.has(tool.name))
    return ProjectPermission.EDIT;
  return ProjectPermission.VIEW;
}

/** Project configuration tools (project-config-tools/) as an MCP project tool group. */
@Injectable()
export class ConfigProjectTools implements McpProjectToolGroup {
  readonly tools: readonly McpProjectTool[];

  constructor(deps: ProjectConfigToolsDeps) {
    this.tools = PROJECT_CONFIG_TOOLS.map((tool): McpProjectTool => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
      scope: tool.scope,
      permission: permissionOf(tool),
      target: 'project',
      changeScopes: CHANGE_SCOPES[tool.name],
      ...(DESTRUCTIVE_TOOLS.has(tool.name)
        ? { annotations: { readOnlyHint: false, destructiveHint: true } }
        : {}),
      run: (ctx, args) =>
        tool.run(
          { user: ctx.user, tokenId: ctx.tokenId, projectId: ctx.projectId },
          args,
          deps,
        ),
    }));
  }
}
