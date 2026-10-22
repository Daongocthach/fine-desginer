import { Global, Module } from '@nestjs/common';
import { RuntimeAccountsStore } from './runtime-accounts.store';
import { RuntimeStoreService } from './runtime-store.service';

/** Global: projects, import and runtime create, read and drop the per-project runtime schemas. */
@Global()
@Module({
  providers: [RuntimeStoreService, RuntimeAccountsStore],
  exports: [RuntimeStoreService, RuntimeAccountsStore],
})
export class RuntimeStoreModule {}
