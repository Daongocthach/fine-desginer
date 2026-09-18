import { Module } from '@nestjs/common';
import { WidgetDefinitionsController } from './widget-definitions.controller';
import { WidgetDefinitionsService } from './widget-definitions.service';

@Module({
  controllers: [WidgetDefinitionsController],
  providers: [WidgetDefinitionsService],
})
export class WidgetDefinitionsModule {}
