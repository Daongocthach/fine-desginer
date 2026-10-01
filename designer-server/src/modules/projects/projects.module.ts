import { Module } from '@nestjs/common';
import { DesignerAgentModule } from '../designer-agent/designer-agent.module';
import { ProjectCodeController } from './project-code.controller';
import { ProjectCodeService } from './project-code.service';
import { ProjectImagesService } from './project-images.service';
import { ProjectLocalizationController } from './project-localization.controller';
import { ProjectLocalizationService } from './project-localization.service';
import { ProjectSymbolsController } from './project-symbols.controller';
import { ProjectSymbolsService } from './project-symbols.service';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';

@Module({
  imports: [DesignerAgentModule],
  controllers: [
    ProjectsController,
    ProjectCodeController,
    ProjectLocalizationController,
    ProjectSymbolsController,
  ],
  providers: [
    ProjectsService,
    ProjectImagesService,
    ProjectCodeService,
    ProjectLocalizationService,
    ProjectSymbolsService,
  ],
})
export class ProjectsModule {}
