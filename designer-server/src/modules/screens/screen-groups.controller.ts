import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import {
  CreateScreenGroupDto,
  UpdateScreenGroupDto,
} from './dto/screen-group.dto';
import { SaveScreenLayoutDto } from './dto/screen-layout.dto';
import { ScreenGroupsService } from './screen-groups.service';

@ApiTags('Screen groups')
@ApiBearerAuth()
@Controller('projects/:projectId')
export class ScreenGroupsController {
  constructor(private readonly service: ScreenGroupsService) {}

  @Get('screen-groups')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  list(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.service.list(projectId);
  }

  @Post('screen-groups')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  create(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateScreenGroupDto,
  ) {
    return this.service.create(projectId, dto);
  }

  @Patch('screen-groups/:groupId')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  update(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: UpdateScreenGroupDto,
  ) {
    return this.service.update(projectId, groupId, dto);
  }

  @Delete('screen-groups/:groupId')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  remove(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('groupId', ParseUUIDPipe) groupId: string,
  ) {
    return this.service.remove(projectId, groupId);
  }

  @Put('screen-layout')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  saveLayout(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: SaveScreenLayoutDto,
  ) {
    return this.service.saveLayout(projectId, dto);
  }
}
