import { Module } from '@nestjs/common';
import { DatasourcesModule } from '../datasources/datasources.module';
import { DesignerAgentModule } from '../designer-agent/designer-agent.module';
import { HmiModule } from '../hmi/hmi.module';
import { StartupScriptsModule } from '../startup-scripts/startup-scripts.module';
import { ProjectArchiveService } from './project-archive.service';
import { ProjectCodeController } from './project-code.controller';
import { ProjectCodeService } from './project-code.service';
import { ProjectImagesService } from './project-images.service';
import { ProjectStartupService } from './project-startup.service';
import { ProjectLocalizationController } from './project-localization.controller';
import { ProjectLocalizationService } from './project-localization.service';
import { ProjectSymbolsController } from './project-symbols.controller';
import { ProjectSymbolsService } from './project-symbols.service';
import { ProjectTagReplaceService } from './project-tag-replace.service';
import { ProjectTagUsagesController } from './project-tag-usages.controller';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';
import { RuntimePortService } from './runtime-port.service';

@Module({
  imports: [
    DatasourcesModule,
    DesignerAgentModule,
    HmiModule,
    StartupScriptsModule,
  ],
  controllers: [
    ProjectsController,
    ProjectCodeController,
    ProjectLocalizationController,
    ProjectSymbolsController,
    ProjectTagUsagesController,
  ],
  providers: [
    ProjectsService,
    ProjectArchiveService,
    ProjectImagesService,
    ProjectCodeService,
    ProjectStartupService,
    ProjectLocalizationService,
    ProjectSymbolsService,
    ProjectTagReplaceService,
    RuntimePortService,
  ],
  exports: [
    RuntimePortService,
    ProjectCodeService,
    ProjectStartupService,
    ProjectsService,
    ProjectLocalizationService,
    ProjectTagReplaceService,
  ],
})
export class ProjectsModule {}
