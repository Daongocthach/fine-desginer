import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { ReadTagValuesDto } from './dto/read-tag-values.dto';
import { TagValuesService } from './tag-values.service';

/** Live values of a project's tags, served from the shared tag value store. */
@ApiTags('Tag values')
@ApiBearerAuth()
@Controller('projects/:projectId/tag-values')
export class ProjectTagValuesController {
  constructor(private readonly service: TagValuesService) {}

  // POST because the tag list (up to 10k IDs) does not fit in a URL.
  @Post()
  @HttpCode(HttpStatus.OK)
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  @ApiOperation({
    summary: 'Latest values of the given tags of a project',
    description:
      'Values come from the shared cache that the server keeps current for every watched tag (OPC UA subscription, or polling once per second); tags not watched by any client are not read from the PLC. For continuous updates use the WebSocket at /api/tag-values/ws, which pushes a snapshot and then changed values only.',
  })
  @ApiOkResponse({
    schema: {
      example: {
        projectId: '10000000-0000-4000-8000-000000000001',
        mode: 'live',
        consumer: 'runtime',
        timestamp: '2026-09-29T10:00:00.000Z',
        values: {
          '40000000-0000-4000-8000-000000000001': {
            value: 42.5,
            quality: 'Good',
            timestamp: '2026-09-29T10:00:00.000Z',
            datasourceId: '30000000-0000-4000-8000-000000000001',
          },
        },
        errors: [],
      },
    },
  })
  read(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: ReadTagValuesDto,
  ) {
    return this.service.read(projectId, dto);
  }
}
