import { Module } from '@nestjs/common';
import { AssetsService } from './assets.service';
import { ComponentLibraryService } from './component-library.service';
import { DocumentsService } from './documents.service';
import { ModelAssetsService } from './model-assets.service';
import { ModelUploadsService } from './model-uploads.service';
import {
  ProjectLibraryController,
  ScreenDocumentsController,
} from './hmi.controller';
import { ReleaseBuildSignal } from './release-build-signal';
import { ReleasesService } from './releases.service';
import { TagSearchService } from './tag-search.service';

@Module({
  controllers: [ScreenDocumentsController, ProjectLibraryController],
  providers: [
    ComponentLibraryService,
    DocumentsService,
    AssetsService,
    ModelAssetsService,
    ModelUploadsService,
    ReleasesService,
    TagSearchService,
    ReleaseBuildSignal,
  ],
  exports: [
    ComponentLibraryService,
    DocumentsService,
    AssetsService,
    ReleasesService,
    TagSearchService,
    ReleaseBuildSignal,
  ],
})
export class HmiModule {}
