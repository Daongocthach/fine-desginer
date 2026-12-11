import type { ConfigTool } from './config-tool.types';
import { DATABASE_CONNECTION_TOOLS } from './database-connection-tools';
import { DATASOURCE_TOOLS } from './datasource-tools';
import { LOCALIZATION_TOOLS } from './localization-tools';
import { MONITORING_TOOLS } from './monitoring-tools';
import { PROJECT_SETTINGS_TOOLS } from './project-settings-tools';
import { PROJECT_SUMMARY_TOOLS } from './project-summary-tools';
import { RUNTIME_DATA_TOOLS } from './runtime-data-tools';
import { SCREEN_GROUP_TOOLS } from './screen-group-tools';
import { TAG_USAGE_TOOLS } from './tag-usage-tools';
import { VARIABLE_TOOLS } from './variable-tools';

export type {
  ConfigTool,
  ConfigToolContext,
  ConfigToolDeps,
  ConfigToolScope,
} from './config-tool.types';
export { ProjectConfigToolsDeps } from './project-config-tools.deps';
export {
  DATASOURCE_TOOLS,
  VARIABLE_TOOLS,
  MONITORING_TOOLS,
  PROJECT_SETTINGS_TOOLS,
  SCREEN_GROUP_TOOLS,
  LOCALIZATION_TOOLS,
  DATABASE_CONNECTION_TOOLS,
  TAG_USAGE_TOOLS,
  RUNTIME_DATA_TOOLS,
  PROJECT_SUMMARY_TOOLS,
};

/**
 * All project-level configuration MCP tools (36 tools across 10 domain groups).
 * Excludes publish, screen deletion, PLC writes and runtime table drops by design.
 */
export const PROJECT_CONFIG_TOOLS: ConfigTool[] = [
  ...PROJECT_SUMMARY_TOOLS,
  ...DATASOURCE_TOOLS,
  ...VARIABLE_TOOLS,
  ...MONITORING_TOOLS,
  ...PROJECT_SETTINGS_TOOLS,
  ...SCREEN_GROUP_TOOLS,
  ...LOCALIZATION_TOOLS,
  ...DATABASE_CONNECTION_TOOLS,
  ...TAG_USAGE_TOOLS,
  ...RUNTIME_DATA_TOOLS,
];
