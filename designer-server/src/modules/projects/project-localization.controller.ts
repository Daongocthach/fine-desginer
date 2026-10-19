import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import {
  AiTranslateDto,
  BulkUpsertTranslationsDto,
  GetTranslationsQueryDto,
  PutGlossaryDto,
  PutProjectLanguagesDto,
  TranslateGlossaryDto,
} from './dto/project-localization.dto';
import { ProjectLocalizationService } from './project-localization.service';

@ApiTags('Project localization')
@ApiBearerAuth()
@Controller('projects/:projectId')
export class ProjectLocalizationController {
  constructor(private readonly service: ProjectLocalizationService) {}

  @Get('languages')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  languages(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.service.getLanguages(projectId);
  }

  @Put('languages')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  putLanguages(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: PutProjectLanguagesDto,
  ) {
    return this.service.putLanguages(projectId, dto);
  }

  @Get('glossary')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  glossary(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.service.getGlossary(projectId);
  }

  @Put('glossary')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  putGlossary(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: PutGlossaryDto,
  ) {
    return this.service.putGlossary(projectId, dto);
  }

  @Post('glossary/starter')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  addStarterGlossary(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.service.addStarterGlossary(projectId);
  }

  @Post('glossary/translate')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  translateGlossary(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: TranslateGlossaryDto,
  ) {
    return this.service.translateGlossary(projectId, dto);
  }

  @Get('translations')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  translations(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: GetTranslationsQueryDto,
  ) {
    return this.service.getTranslations(projectId, query);
  }

  @Put('translations')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  bulkUpsert(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: BulkUpsertTranslationsDto,
  ) {
    return this.service.bulkUpsert(projectId, dto);
  }

  @Post('translations/ai')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  aiTranslate(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: AiTranslateDto,
  ) {
    return this.service.aiTranslate(projectId, dto);
  }
}
