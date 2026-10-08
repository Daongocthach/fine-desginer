import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ScreenCollaborationGateway } from './screen-collaboration.gateway';
import { ScreenDesignEvents } from './screen-design-events.service';
import { ScreensController } from './screens.controller';
import { ScreensService } from './screens.service';
import { ScreenImagesService } from './screen-images.service';
@Module({
  imports: [AuthModule],
  controllers: [ScreensController],
  providers: [
    ScreensService,
    ScreenImagesService,
    ScreenDesignEvents,
    ScreenCollaborationGateway,
  ],
  exports: [ScreensService],
})
export class ScreensModule {}
