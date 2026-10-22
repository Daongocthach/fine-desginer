import { EventHandlersModule } from './modules/event-handlers/event-handlers.module';
import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { ProjectAccessGuard } from './common/guards/project-access.guard';
import { RolesGuard } from './common/guards/roles.guard';
import {
  ProjectChangesInterceptor,
  ProjectChangesModule,
} from './common/realtime/project-changes';
import { validateEnvironment } from './config/env.validation';
import { PrismaModule } from './database/prisma.module';
import { RedisModule } from './database/redis.module';
import { HealthController } from './health.controller';
import { AccessControlModule } from './modules/access-control/access-control.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { MonitoringModule } from './modules/monitoring/monitoring.module';
import { DatabaseConnectionsModule } from './modules/database-connections/database-connections.module';
import { DatasourcesModule } from './modules/datasources/datasources.module';
import { DesignerAgentModule } from './modules/designer-agent/designer-agent.module';
import { HmiModule } from './modules/hmi/hmi.module';
import { McpModule } from './modules/mcp/mcp.module';
import { ProjectMembersModule } from './modules/project-members/project-members.module';
import { ProjectsModule } from './modules/projects/projects.module';
import { ReleasePackagesModule } from './modules/release-packages/release-packages.module';
import { RuntimeModule } from './modules/runtime/runtime.module';
import { RuntimeStoreModule } from './modules/runtime-store/runtime-store.module';
import { ScreensModule } from './modules/screens/screens.module';
import { TagsModule } from './modules/tags/tags.module';
import { UsersModule } from './modules/users/users.module';
import { WidgetActionsModule } from './modules/widget-actions/widget-actions.module';
import { WidgetBindingsModule } from './modules/widget-bindings/widget-bindings.module';
import { WidgetDefinitionsModule } from './modules/widget-definitions/widget-definitions.module';
import { WidgetsModule } from './modules/widgets/widgets.module';
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
    // Limits are applied per route with UserThrottlerGuard + @Throttle.
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 60 }]),
    PrismaModule,
    RedisModule,
    ProjectChangesModule,
    AuditModule,
    MonitoringModule,
    AuthModule,
    AccessControlModule,
    UsersModule,
    HmiModule,
    ProjectsModule,
    ReleasePackagesModule,
    ProjectMembersModule,
    RuntimeStoreModule,
    RuntimeModule,
    DatasourcesModule,
    DatabaseConnectionsModule,
    DesignerAgentModule,
    McpModule,
    TagsModule,
    ScreensModule,
    WidgetDefinitionsModule,
    WidgetsModule,
    WidgetBindingsModule,
    WidgetActionsModule,
    EventHandlersModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_GUARD, useClass: ProjectAccessGuard },
    // Open designers refetch what other users changed in their project.
    { provide: APP_INTERCEPTOR, useClass: ProjectChangesInterceptor },
  ],
})
export class AppModule {}
