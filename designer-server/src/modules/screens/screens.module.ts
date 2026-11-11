import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ScreenCollaborationGateway } from './screen-collaboration.gateway';
import { ScreenDesignEvents } from './screen-design-events.service';
import { ScreenGroupsController } from './screen-groups.controller';
import { ScreenGroupsService } from './screen-groups.service';
import { ScreensController } from './screens.controller';
import { ScreensService } from './screens.service';
import { ScreenImagesService } from './screen-images.service';
@Module({
  imports: [AuthModule],
  controllers: [ScreensController, ScreenGroupsController],
  providers: [
    ScreensService,
    ScreenGroupsService,
    ScreenImagesService,
    ScreenDesignEvents,
    ScreenCollaborationGateway,
  ],
  exports: [ScreensService],
})
export class ScreensModule {}
