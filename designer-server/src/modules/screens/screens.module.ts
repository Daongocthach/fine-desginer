import { Module } from '@nestjs/common';
import { ScreensController } from './screens.controller';
import { ScreensService } from './screens.service';
import { ScreenImagesService } from './screen-images.service';
@Module({
  controllers: [ScreensController],
  providers: [ScreensService, ScreenImagesService],
  exports: [ScreensService],
})
export class ScreensModule {}
