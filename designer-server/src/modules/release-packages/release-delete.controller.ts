import {
  Controller,
  Delete,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { ReleaseDeleteService } from './release-delete.service';

@ApiTags('Releases')
@ApiBearerAuth()
@Controller('projects/:projectId/releases/:releaseId')
export class ReleaseDeleteController {
  constructor(private readonly deletes: ReleaseDeleteService) {}

  /** Deletes a release that is not live and not building. */
  @Delete()
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  @ApiOperation({ summary: 'Delete a release that is not live and not building' })
  remove(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('releaseId', ParseUUIDPipe) releaseId: string,
  ) {
    return this.deletes.remove(projectId, releaseId);
  }
}
