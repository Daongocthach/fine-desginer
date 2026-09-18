import { Module } from '@nestjs/common';
import { WidgetActionsController } from './widget-actions.controller';
import { WidgetActionsService } from './widget-actions.service';
@Module({
  controllers: [WidgetActionsController],
  providers: [WidgetActionsService],
})
export class WidgetActionsModule {}
