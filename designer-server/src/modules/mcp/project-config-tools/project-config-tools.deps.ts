import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { DatabaseConnectionsService } from '../../database-connections/database-connections.service';
import { DatabaseQueryService } from '../../database-connections/query/database-query.service';
import { DatasourcesService } from '../../datasources/datasources.service';
import { AlarmsService } from '../../monitoring/alarms.service';
import { ProjectLocalizationService } from '../../projects/project-localization.service';
import { ProjectTagReplaceService } from '../../projects/project-tag-replace.service';
import { ProjectsService } from '../../projects/projects.service';
import { RuntimePortService } from '../../projects/runtime-port.service';
import { RuntimeDataEditService } from '../../runtime/runtime-data-edit.service';
import { RuntimeDataService } from '../../runtime/runtime-data.service';
import { ScreenGroupsService } from '../../screens/screen-groups.service';
import { ScreensService } from '../../screens/screens.service';
import { VariablesService } from '../../tags/variables.service';
import type { ConfigToolDeps } from './config-tool.types';

/**
 * NestJS DI holder bundling every domain service needed by `PROJECT_CONFIG_TOOLS`.
 * Register this provider in `McpModule` once the project-level MCP router is wired.
 */
@Injectable()
export class ProjectConfigToolsDeps implements ConfigToolDeps {
  constructor(
    readonly prisma: PrismaService,
    readonly datasources: DatasourcesService,
    readonly variables: VariablesService,
    readonly alarms: AlarmsService,
    readonly projects: ProjectsService,
    readonly runtimePorts: RuntimePortService,
    readonly screens: ScreensService,
    readonly screenGroups: ScreenGroupsService,
    readonly localization: ProjectLocalizationService,
    readonly databaseConnections: DatabaseConnectionsService,
    readonly databaseQueries: DatabaseQueryService,
    readonly tagReplace: ProjectTagReplaceService,
    readonly runtimeData: RuntimeDataService,
    readonly runtimeDataEdit: RuntimeDataEditService,
  ) {}
}
