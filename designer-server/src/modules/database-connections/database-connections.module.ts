import { Module } from '@nestjs/common';
import { databaseAdaptersProvider } from './adapters/database-adapters.provider';
import { DatabaseConnectionTestService } from './database-connection-test.service';
import { DatabaseConnectionsController } from './database-connections.controller';
import { DatabaseConnectionsService } from './database-connections.service';
import { DatabaseCredentialsService } from './database-credentials.service';
import { TestConcurrencyLimiter } from './test-concurrency-limiter';

@Module({
  controllers: [DatabaseConnectionsController],
  providers: [
    DatabaseConnectionsService,
    DatabaseCredentialsService,
    DatabaseConnectionTestService,
    TestConcurrencyLimiter,
    databaseAdaptersProvider,
  ],
})
export class DatabaseConnectionsModule {}
