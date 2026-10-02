import { Module } from '@nestjs/common';
import { AssetsService } from './assets.service';
import { ComponentLibraryService } from './component-library.service';
import { DocumentsService } from './documents.service';
import { ProjectLibraryController, ScreenDocumentsController } from './hmi.controller';
import { ReleasesService } from './releases.service';
import { TagSearchService } from './tag-search.service';

@Module({
  controllers: [ScreenDocumentsController, ProjectLibraryController],
  providers: [ComponentLibraryService, DocumentsService, AssetsService, ReleasesService, TagSearchService],
  exports: [ComponentLibraryService, DocumentsService, AssetsService, ReleasesService, TagSearchService],
})
export class HmiModule {}
