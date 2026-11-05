import { Global, Module } from '@nestjs/common';
import { RuntimeStoreService } from './runtime-store.service';

/** Lazy, empty SQLite storage per project; no account provisioning or Postgres copy. */
@Global()
@Module({ providers: [RuntimeStoreService], exports: [RuntimeStoreService] })
export class RuntimeStoreModule {}
