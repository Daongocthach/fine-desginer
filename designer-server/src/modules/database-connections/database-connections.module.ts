import { Module } from '@nestjs/common';
import { databaseAdaptersProvider } from './adapters/database-adapters.provider';
import { DatabaseConnectionTestService } from './database-connection-test.service';
import { DatabaseConnectionsController } from './database-connections.controller';
import { DatabaseConnectionsService } from './database-connections.service';
import { DatabaseCredentialsService } from './database-credentials.service';
import { DatabaseQueryService } from './query/database-query.service';
import { TestConcurrencyLimiter } from './test-concurrency-limiter';

@Module({
  controllers: [DatabaseConnectionsController],
  providers: [
    DatabaseConnectionsService,
    DatabaseCredentialsService,
    DatabaseConnectionTestService,
    TestConcurrencyLimiter,
    databaseAdaptersProvider,
    DatabaseQueryService,
  ],
  // DATA_TABLE widgets of a release run their query for runtime viewers.
  exports: [DatabaseConnectionsService, DatabaseQueryService],
})
export class DatabaseConnectionsModule {}
