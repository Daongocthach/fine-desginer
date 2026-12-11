import { RuntimeLoginService } from './runtime-login.service';
import { RuntimeSqlService } from './runtime-sql.service';
import { RuntimeDataEditService } from './runtime-data-edit.service';
import { Module } from '@nestjs/common';
import { DatabaseConnectionsModule } from '../database-connections/database-connections.module';
import { HmiModule } from '../hmi/hmi.module';
import { RuntimeDataController } from './runtime-data.controller';
import { RuntimeDataService } from './runtime-data.service';
import { RuntimeDbQueryService } from './runtime-db-query.service';
import { RuntimeController } from './runtime.controller';
import { RuntimeLegacyController } from './runtime-legacy.controller';
import { RuntimePublicationService } from './runtime-publication.service';

/** Anonymous published runtime, plus Designer-admin management of project SQLite data. */
@Module({
  imports: [HmiModule, DatabaseConnectionsModule],
  controllers: [
    RuntimeController,
    RuntimeLegacyController,
    RuntimeDataController,
  ],
  providers: [
    RuntimePublicationService,
    RuntimeLoginService,
    RuntimeDataService,
    RuntimeDataEditService,
    RuntimeSqlService,
    RuntimeDbQueryService,
  ],
  exports: [
    RuntimePublicationService,
    RuntimeLoginService,
    RuntimeDataService,
    RuntimeDataEditService,
  ],
})
export class RuntimeModule {}
