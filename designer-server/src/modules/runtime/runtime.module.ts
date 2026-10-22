import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseConnectionsModule } from '../database-connections/database-connections.module';
import { HmiModule } from '../hmi/hmi.module';
import { RuntimeAccessService } from './runtime-access.service';
import { RuntimeAccountsController } from './runtime-accounts.controller';
import { RuntimeAccountsService } from './runtime-accounts.service';
import { RuntimeAdminController } from './runtime-admin.controller';
import { RuntimeAdminService } from './runtime-admin.service';
import { RuntimeAuthController } from './runtime-auth.controller';
import { RuntimeAuthService } from './runtime-auth.service';
import { RuntimeController } from './runtime.controller';
import { RuntimePolicyService } from './runtime-policy';
import { RuntimeViewerGuard } from './runtime-viewer.guard';
import { RuntimeViewerService } from './runtime-viewer.service';

/**
 * Runtime access: sign-in with the project's own accounts (stored in its
 * schema, see RuntimeStoreModule), roles and permissions published with each
 * release, and role-filtered runtime data.
 */
@Module({
  imports: [AuthModule, HmiModule, DatabaseConnectionsModule],
  controllers: [
    RuntimeAuthController,
    RuntimeController,
    RuntimeAccountsController,
    RuntimeAdminController,
  ],
  providers: [
    RuntimeAuthService,
    RuntimePolicyService,
    RuntimeViewerService,
    RuntimeAccessService,
    RuntimeAccountsService,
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
