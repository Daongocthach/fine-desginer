import type { AuthUser } from '../../../common/interfaces/auth-user.interface';
import type { PrismaService } from '../../../database/prisma.service';
import type { DatabaseConnectionsService } from '../../database-connections/database-connections.service';
import type { DatabaseQueryService } from '../../database-connections/query/database-query.service';
import type { DatasourcesService } from '../../datasources/datasources.service';
import type { AlarmsService } from '../../monitoring/alarms.service';
import type { ProjectLocalizationService } from '../../projects/project-localization.service';
import type { ProjectTagReplaceService } from '../../projects/project-tag-replace.service';
import type { ProjectsService } from '../../projects/projects.service';
import type { RuntimePortService } from '../../projects/runtime-port.service';
import type { RuntimeDataEditService } from '../../runtime/runtime-data-edit.service';
import type { RuntimeDataService } from '../../runtime/runtime-data.service';
import type { ScreenGroupsService } from '../../screens/screen-groups.service';
import type { ScreensService } from '../../screens/screens.service';
import type { VariablesService } from '../../tags/variables.service';

export type ConfigToolScope = 'read' | 'write';

/**
 * Caller context passed to a project configuration tool.
 * Project membership and READ/WRITE permissions are already verified before `run` is invoked.
 */
export interface ConfigToolContext {
  user: AuthUser;
  tokenId: string;
  projectId: string;
}

/** Existing domain services injected once via `ProjectConfigToolsDeps`. */
export interface ConfigToolDeps {
  prisma: PrismaService;
  datasources: DatasourcesService;
  variables: VariablesService;
  alarms: AlarmsService;
  projects: ProjectsService;
  runtimePorts: RuntimePortService;
  screens: ScreensService;
  screenGroups: ScreenGroupsService;
  localization: ProjectLocalizationService;
  databaseConnections: DatabaseConnectionsService;
  databaseQueries: DatabaseQueryService;
  tagReplace: ProjectTagReplaceService;
  runtimeData: RuntimeDataService;
  runtimeDataEdit: RuntimeDataEditService;
}

export interface ConfigTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  scope: ConfigToolScope;
  run(
    ctx: ConfigToolContext,
    args: Record<string, unknown>,
    deps: ConfigToolDeps,
  ): Promise<unknown>;
}
