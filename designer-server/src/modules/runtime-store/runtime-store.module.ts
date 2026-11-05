import { Global, Module } from '@nestjs/common';
import { RuntimeAccountsStore } from './runtime-accounts.store';
import { RuntimePostgresMigrationService } from './runtime-postgres-migration.service';
import { RuntimeStoreService } from './runtime-store.service';

/** Global runtime account storage and one-time legacy Postgres import. */
@Global()
@Module({
  providers: [
    RuntimeStoreService,
    RuntimeAccountsStore,
    RuntimePostgresMigrationService,
  ],
  exports: [RuntimeStoreService, RuntimeAccountsStore],
})
export class RuntimeStoreModule {}
