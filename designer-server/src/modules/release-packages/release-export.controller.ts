import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { ReleaseExportService } from './release-export.service';

@ApiTags('Releases')
@ApiBearerAuth()
@Controller('projects/:projectId/releases/:releaseId')
export class ReleaseExportController {
  constructor(private readonly exports: ReleaseExportService) {}

  /** ZIP of a READY release: manifest.json, dist/ (runnable Runtime) and project/ (data to import). */
  @Get('export')
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  @ApiOperation({
    summary: 'Download a READY release as a project package (ZIP)',
  })
  @ApiProduces('application/zip')
  @Header('Cache-Control', 'no-store')
  async export(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('releaseId', ParseUUIDPipe) releaseId: string,
  ) {
    const result = await this.exports.export(projectId, releaseId);
    return new StreamableFile(result.stream, {
      type: 'application/zip',
      disposition: `attachment; filename="${result.fileName}"`,
    });
  }
}
