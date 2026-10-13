import { Module } from '@nestjs/common';
import { DatasourcesModule } from '../datasources/datasources.module';
import { TagsController } from './tags.controller';
import { TagsService } from './tags.service';
import { VariablesController } from './variables.controller';
import { VariablesService } from './variables.service';

@Module({
  imports: [DatasourcesModule],
  controllers: [TagsController, VariablesController],
  providers: [TagsService, VariablesService],
  exports: [TagsService, VariablesService],
})
export class TagsModule {}
