import { Global, Module } from '@nestjs/common';
import { RuntimeStoreService } from './runtime-store.service';
import { ProjectDirectoryService } from './project-directory.service';

/** Lazy, empty SQLite storage per project; no account provisioning or Postgres copy. */
@Global()
@Module({
  providers: [RuntimeStoreService, ProjectDirectoryService],
  exports: [RuntimeStoreService, ProjectDirectoryService],
})
export class RuntimeStoreModule {}
