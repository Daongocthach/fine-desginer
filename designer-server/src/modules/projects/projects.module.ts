import { Module } from '@nestjs/common';
import { ProjectImagesService } from './project-images.service';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';
@Module({
  controllers: [ProjectsController],
  providers: [ProjectsService, ProjectImagesService],
})
export class ProjectsModule {}
