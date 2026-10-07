import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseConnectionsModule } from '../database-connections/database-connections.module';
import { HmiModule } from '../hmi/hmi.module';
import { RuntimeAccessService } from './runtime-access.service';
import { RuntimeAdminController } from './runtime-admin.controller';
import { RuntimeAdminService } from './runtime-admin.service';
import { RuntimeAuthController } from './runtime-auth.controller';
import { RuntimeAuthService } from './runtime-auth.service';
import { RuntimeController } from './runtime.controller';
import { RuntimeViewerGuard } from './runtime-viewer.guard';
import { RuntimeViewerService } from './runtime-viewer.service';

/** Per-project runtime accounts, roles and role-filtered runtime data. */
@Module({
  imports: [AuthModule, HmiModule, DatabaseConnectionsModule],
  controllers: [
    RuntimeAuthController,
    RuntimeController,
    RuntimeAdminController,
  ],
  providers: [
    RuntimeAuthService,
    RuntimeViewerService,
    RuntimeAccessService,
    RuntimeAdminService,
    RuntimeViewerGuard,
  ],
  // Live tag values (DatasourcesModule) apply the same viewer rules.
  exports: [
    RuntimeAuthService,
    RuntimeViewerService,
    RuntimeAccessService,
    RuntimeViewerGuard,
  ],
})
export class RuntimeModule {}
