import { ProjectCodeController } from './project-code.controller';
import { ProjectCodeService } from './project-code.service';
import { Module } from '@nestjs/common';
import { ProjectImagesService } from './project-images.service';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';
@Module({
  controllers: [ProjectsController, ProjectCodeController],
  providers: [ProjectsService, ProjectImagesService, ProjectCodeService],
})
export class ProjectsModule {}
