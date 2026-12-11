import { Module } from '@nestjs/common';
import { DatabaseConnectionsModule } from '../database-connections/database-connections.module';
import { DatasourcesModule } from '../datasources/datasources.module';
import { DesignerAgentModule } from '../designer-agent/designer-agent.module';
import { EventHandlersModule } from '../event-handlers/event-handlers.module';
import { MonitoringModule } from '../monitoring/monitoring.module';
import { ProjectsModule } from '../projects/projects.module';
import { RuntimeModule } from '../runtime/runtime.module';
import { ScreensModule } from '../screens/screens.module';
import { TagsModule } from '../tags/tags.module';
import { AccessTokensController } from './access-tokens.controller';
import { AccessTokensService } from './access-tokens.service';
import { McpAuthGuard } from './mcp-auth.guard';
import { McpController } from './mcp.controller';
import { McpDraftsController } from './mcp-drafts.controller';
import { McpToolsService } from './mcp-tools.service';
import { ProjectConfigToolsDeps } from './project-config-tools';
import {
  ConfigProjectTools,
  McpProjectToolRegistry,
  ScreenEventProjectTools,
  ScriptProjectTools,
} from './project-tools';

/** MCP endpoint and the personal access tokens that open it. */
@Module({
  imports: [
    DesignerAgentModule,
    ProjectsModule,
    EventHandlersModule,
    DatasourcesModule,
    TagsModule,
    MonitoringModule,
    ScreensModule,
    DatabaseConnectionsModule,
    RuntimeModule,
  ],
  controllers: [AccessTokensController, McpController, McpDraftsController],
  providers: [
    AccessTokensService,
    ScriptProjectTools,
    ScreenEventProjectTools,
    ProjectConfigToolsDeps,
    ConfigProjectTools,
    McpProjectToolRegistry,
    McpToolsService,
    McpAuthGuard,
  ],
})
export class McpModule {}
