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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { DatasourcesService } from './datasources.service';
import { CreateDatasourceDto } from './dto/create-datasource.dto';
import { BrowseOpcUaDto } from './dto/browse-opc-ua.dto';
import { UpdateDatasourceDto } from './dto/update-datasource.dto';
@ApiTags('Datasources')
@ApiBearerAuth()
@Controller('datasources')
export class DatasourcesController {
  constructor(private readonly service: DatasourcesService) {}
  @Get() findAll(@CurrentUser() user: AuthUser) {
    return this.service.findAll(user);
  }
  @Get('library') library() {
    return this.service.library();
  }
  @Post() @ProjectAccess(ProjectPermission.ADMIN, 'datasource') create(
    @Body() dto: CreateDatasourceDto,
  ) {
    return this.service.create(dto);
  }
  @Post(':id/test-connection')
  @ProjectAccess(ProjectPermission.VIEW, 'datasource')
  testConnection(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.testConnection(id);
  }
  @Get(':id/snapshot')
  @ProjectAccess(ProjectPermission.VIEW, 'datasource')
  snapshot(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('consumer') consumer?: string,
  ) {
    return this.service.snapshot(id, consumer);
  }
  @Get(':id/browse')
  @ApiOperation({
    summary: 'Browse direct children or all descendants of an OPC UA node',
  })
  @ProjectAccess(ProjectPermission.VIEW, 'datasource')
  browse(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: BrowseOpcUaDto,
  ) {
    return this.service.browse(id, query.nodeId, query.recursive);
  }
  @Get(':id') @ProjectAccess(ProjectPermission.VIEW, 'datasource') findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(id);
  }
  @Patch(':id') @ProjectAccess(ProjectPermission.ADMIN, 'datasource') update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDatasourceDto,
  ) {
    return this.service.update(id, dto);
  }
  @Delete(':id') @ProjectAccess(ProjectPermission.ADMIN, 'datasource') remove(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(id);
  }
}
