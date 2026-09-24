import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { CreateTagDto } from './dto/create-tag.dto';
import { CreateTagsDto } from './dto/create-tags.dto';
import { UpdateTagDto } from './dto/update-tag.dto';
import { TagsService } from './tags.service';
@ApiTags('Tags')
@ApiBearerAuth()
@Controller('tags')
export class TagsController {
  constructor(private readonly service: TagsService) {}
  @Get() findAll(@CurrentUser() user: AuthUser) {
    return this.service.findAll(user);
  }
  @Post()
  @ProjectAccess(ProjectPermission.EDIT, 'tag')
  create(@Body() dto: CreateTagDto) {
    return this.service.create(dto);
  }
  @Post('bulk')
  @ProjectAccess(ProjectPermission.EDIT, 'tag')
  createBulk(@Body() dto: CreateTagsDto) {
    return this.service.createBulk(dto);
  }
  @Get(':id') @ProjectAccess(ProjectPermission.VIEW, 'tag') findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(id);
  }
  @Patch(':id') @ProjectAccess(ProjectPermission.EDIT, 'tag') update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTagDto,
  ) {
    return this.service.update(id, dto);
  }
  @Delete(':id') @ProjectAccess(ProjectPermission.EDIT, 'tag') remove(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(id);
  }
}
