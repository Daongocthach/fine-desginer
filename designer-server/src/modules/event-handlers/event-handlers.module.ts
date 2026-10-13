import { Module } from '@nestjs/common';
import { EventHandlersController } from './event-handlers.controller';
import { EventHandlersService } from './event-handlers.service';

@Module({
  controllers: [EventHandlersController],
  providers: [EventHandlersService],
  exports: [EventHandlersService],
})
export class EventHandlersModule {}
