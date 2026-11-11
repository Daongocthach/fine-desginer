import { BadRequestException, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { diskStorage } from 'multer';
import { HmiModule } from '../hmi/hmi.module';
import { ProjectImportController } from './project-import.controller';
import { ProjectImportService } from './project-import.service';
import { ReleaseBuildWorker } from './release-build-worker.service';
import { ReleaseBuilderService } from './release-builder.service';
import { ReleaseDeleteController } from './release-delete.controller';
import { ReleaseDeleteService } from './release-delete.service';
import { ReleaseExportController } from './release-export.controller';
import { ReleaseExportService } from './release-export.service';
import { ReleaseStorage } from './release-storage';
import { RuntimeSiteService } from './runtime-site.service';

/** Release builds (Runtime dist per release), runtime static serving, export and import of project packages. */
@Module({
  imports: [
    HmiModule,
    // Package uploads go to disk (never memory), under a random name, with the configured size limit.
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const storage = new ReleaseStorage(config);
        mkdirSync(storage.incomingDir(), { recursive: true });
        return {
          storage: diskStorage({
            destination: storage.incomingDir(),
            filename: (_request, _file, callback) =>
              callback(null, `${randomUUID()}.zip`),
          }),
          limits: { files: 1, fields: 5 },
          fileFilter: (_request, file, callback) => {
            const zip =
              /\.zip$/i.test(file.originalname) ||
              ['application/zip', 'application/x-zip-compressed'].includes(
                file.mimetype,
              );
            callback(
              zip
                ? null
                : new BadRequestException({
                    message: 'Choose a .zip project package',
                    code: 'PACKAGE_INVALID',
                  }),
              zip,
            );
          },
        };
      },
    }),
  ],
  controllers: [
    ReleaseExportController,
    ReleaseDeleteController,
    ProjectImportController,
  ],
  providers: [
    ReleaseStorage,
    ReleaseBuilderService,
    ReleaseBuildWorker,
    RuntimeSiteService,
    ReleaseExportService,
    ReleaseDeleteService,
    ProjectImportService,
  ],
  exports: [ReleaseStorage, RuntimeSiteService],
})
export class ReleasePackagesModule {}
