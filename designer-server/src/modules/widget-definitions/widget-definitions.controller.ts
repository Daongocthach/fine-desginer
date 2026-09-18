import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { CreateWidgetDefinitionDto } from './dto/create-widget-definition.dto';
import { ListWidgetDefinitionsQueryDto } from './dto/list-widget-definitions-query.dto';
import { UpdateWidgetDefinitionDto } from './dto/update-widget-definition.dto';
import { WidgetDefinitionsService } from './widget-definitions.service';

@ApiTags('Widget Definitions')
@ApiBearerAuth()
@Controller('widget-definitions')
export class WidgetDefinitionsController {
  constructor(private readonly service: WidgetDefinitionsService) {}

  @Get()
  findAll(
    @CurrentUser() user: AuthUser,
    @Query() query: ListWidgetDefinitionsQueryDto,
  ) {
    return this.service.findAll(user, query);
  }

  @Get(':type')
  findOne(@Param('type') type: string, @CurrentUser() user: AuthUser) {
    return this.service.findOne(type, user);
  }

  @Post()
  @Roles(Role.ADMIN)
  create(@Body() dto: CreateWidgetDefinitionDto) {
    return this.service.create(dto);
  }

  @Patch(':type')
  @Roles(Role.ADMIN)
  update(@Param('type') type: string, @Body() dto: UpdateWidgetDefinitionDto) {
    return this.service.update(type, dto);
  }

  @Delete(':type')
  @Roles(Role.ADMIN)
  remove(@Param('type') type: string) {
    return this.service.remove(type);
  }
}
