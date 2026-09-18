import { Module } from '@nestjs/common';
import { WidgetBindingsController } from './widget-bindings.controller';
import { WidgetBindingsService } from './widget-bindings.service';
@Module({
  controllers: [WidgetBindingsController],
  providers: [WidgetBindingsService],
})
export class WidgetBindingsModule {}
