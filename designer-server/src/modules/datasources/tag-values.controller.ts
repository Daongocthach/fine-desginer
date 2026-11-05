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
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { ReadTagValuesDto } from './dto/read-tag-values.dto';
import { ReadVariableDto } from './dto/read-variable.dto';
import { WriteTagValueDto } from './dto/write-tag-value.dto';
import { WriteTagValuesDto } from './dto/write-tag-values.dto';
import { WriteVariableDto } from './dto/write-variable.dto';
import { TagValuesService } from './tag-values.service';
import { TagWriteService } from './tag-write.service';

/** Live values of a project's tags, served from the shared tag value store. */
@ApiTags('Tag values')
@ApiBearerAuth()
@Controller('projects/:projectId/tag-values')
export class ProjectTagValuesController {
  constructor(
    private readonly service: TagValuesService,
    private readonly writer: TagWriteService,
  ) {}

  // POST because the tag list (up to 100k IDs) does not fit in a URL.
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

  // Writes reach real equipment: EDIT permission, a writable tag and the
  // designer connection rule are all required. Designer writes are always the
  // designer consumer: runtime writes go through /runtime/:projectId, where the
  // active release and the write limits apply.
  @Post('write')
  @HttpCode(HttpStatus.OK)
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  @ApiOperation({
    summary: 'Write a value to the PLC node of a writable tag',
    description:
      'Only tags with access WRITE or READ_WRITE on an OPC UA or Modbus TCP datasource (Modbus: coils and holding registers). Designer writes require a STOPPED project (`consumer` is always designer here; runtime writes use /runtime/:projectId/tag-values/write). The value is converted to the node data type.',
  })
  @ApiOkResponse({
    schema: {
      example: {
        tagId: '40000000-0000-4000-8000-000000000001',
        status: 'Good',
        timestamp: '2026-10-01T10:00:00.000Z',
      },
    },
  })
  write(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: WriteTagValueDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.writer.write(
      projectId,
      { ...dto, consumer: 'designer' },
      user?.id,
    );
  }

  @Post('write-many')
  @HttpCode(HttpStatus.OK)
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  @ApiOperation({
    summary: 'Write several tags at once',
    description:
      'Same rules as /write for every tag. Writes to one connection are sent together (Modbus: adjacent holding registers in one request). Every tag gets its own result; `error` is set when it was not written.',
  })
  writeMany(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: WriteTagValuesDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.writer.writeMany(
      projectId,
      dto.writes.map((write) => ({ ...write, consumer: 'designer' as const })),
      user?.id,
    );
  }

  @Post('variables')
  @HttpCode(HttpStatus.OK)
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  @ApiOperation({
    summary: 'Write an internal variable by name',
    description:
      'Used by scripts (setVar). The value is checked against the variable type; null resets it. Always the designer consumer, as for tag writes.',
  })
  writeVariable(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: WriteVariableDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.writer.writeVariable(
      projectId,
      { name: dto.name, value: dto.value, consumer: 'designer' },
      user?.id,
    );
  }

  @Post('variables/read')
  @HttpCode(HttpStatus.OK)
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  @ApiOperation({
    summary: 'Read an internal variable by name',
    description:
      'Used by scripts (getVar). 404 when the project has no variable with this name.',
  })
  async readVariable(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: ReadVariableDto,
  ) {
    const tagId = await this.writer.variableId(projectId, dto.name);
    const response = await this.service.read(projectId, {
      tagIds: [tagId],
      mode: 'live',
      consumer: dto.consumer ?? 'designer',
    });
    return {
      name: dto.name,
      tagId,
      ...(response.values[tagId] ?? { value: null }),
    };
  }
}
