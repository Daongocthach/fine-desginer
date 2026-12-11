import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { GenerateEquipmentModelDto } from './dto/equipment-model.dto';
import { EquipmentModelsService } from './equipment-models.service';

/** Parametric equipment models (tanks, pumps, pipes, stack lights…) for the 3D editor. */
@ApiTags('HMI component library')
@ApiBearerAuth()
@Controller('projects/:projectId/assets/models/equipment')
export class EquipmentModelsController {
  constructor(private readonly equipment: EquipmentModelsService) {}

  /** Kinds with their category, summary and params. */
  @Get()
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  catalog(@Param('projectId', ParseUUIDPipe) _projectId: string) {
    return this.equipment.catalog();
  }

  /** Generates a model and stores it as a project model asset. */
  @Post()
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  generate(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: GenerateEquipmentModelDto,
  ) {
    return this.equipment.generate(projectId, dto);
  }
}
