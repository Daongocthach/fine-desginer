import { Module } from '@nestjs/common';
import { DatasourcesModule } from '../datasources/datasources.module';
import { StartupScriptsService } from './startup-scripts.service';

@Module({
  imports: [DatasourcesModule],
  providers: [StartupScriptsService],
  exports: [StartupScriptsService],
})
export class StartupScriptsModule {}
