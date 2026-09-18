import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { CreateScreenDto } from './dto/create-screen.dto';
import { UpdateScreenDto } from './dto/update-screen.dto';
import { ScreensService } from './screens.service';
@ApiTags('Screens')
@ApiBearerAuth()
@Controller('screens')
export class ScreensController {
  constructor(private readonly service: ScreensService) {}
  @Get()
  @ApiQuery({ name: 'projectId', required: false, type: String })
  findAll(
    @CurrentUser() user: AuthUser,
    @Query('projectId') projectId?: string,
  ) {
    return this.service.findAll(user, projectId);
  }
  @Post() @ProjectAccess(ProjectPermission.EDIT, 'screen') create(
    @Body() dto: CreateScreenDto,
  ) {
    return this.service.create(dto);
  }
  @Get(':id') @ProjectAccess(ProjectPermission.VIEW, 'screen') findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(id);
  }
  @Patch(':id') @ProjectAccess(ProjectPermission.EDIT, 'screen') update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateScreenDto,
  ) {
    return this.service.update(id, dto);
  }
  @Delete(':id') @ProjectAccess(ProjectPermission.EDIT, 'screen') remove(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(id);
  }
}
