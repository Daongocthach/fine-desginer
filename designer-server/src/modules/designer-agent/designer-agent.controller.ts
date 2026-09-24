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
import { DesignerAgentService } from './designer-agent.service';
import { ValidateAgentDesignDto } from './dto/validate-agent-design.dto';

@ApiTags('Designer Agent')
@ApiBearerAuth()
@Controller('designer-agent/screens')
export class DesignerAgentController {
  constructor(private readonly service: DesignerAgentService) {}

  @Get(':id/context')
  @ProjectAccess(ProjectPermission.VIEW, 'screen')
  getContext(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.getContext(id);
  }

  @Post(':id/validate')
  @ProjectAccess(ProjectPermission.EDIT, 'screen')
  validate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() proposal: ValidateAgentDesignDto,
  ) {
    return this.service.validate(id, proposal);
  }
}
