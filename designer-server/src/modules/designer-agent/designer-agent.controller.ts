import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { UserThrottlerGuard } from '../../common/guards/user-throttler.guard';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { DesignerAgentService } from './designer-agent.service';
import { ValidateAgentDesignDto } from './dto/validate-agent-design.dto';
import { ApplyAgentProposalDto } from './dto/agent-design-operation.dto';
import { ChatAgentDto } from './dto/chat-agent.dto';

@ApiTags('Designer Agent')
@ApiBearerAuth()
@Controller('designer-agent/screens')
export class DesignerAgentController {
  constructor(private readonly service: DesignerAgentService) {}

  @Get(':id/settings')
  @ProjectAccess(ProjectPermission.VIEW, 'screen')
  settings(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.settings(id);
  }

  @Post(':id/chat')
  @ProjectAccess(ProjectPermission.EDIT, 'screen')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  chat(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ChatAgentDto) {
    return this.service.chat(id, dto);
  }

  @Post(':id/chat/:requestId/cancel')
  @ProjectAccess(ProjectPermission.EDIT, 'screen')
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('requestId', ParseUUIDPipe) requestId: string,
  ) {
    return this.service.cancel(id, requestId);
  }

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
    return this.service.validateProposal(id, proposal);
  }

  @Post(':id/apply')
  @ProjectAccess(ProjectPermission.EDIT, 'screen')
  apply(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() proposal: ApplyAgentProposalDto,
  ) {
    return this.service.apply(id, proposal);
  }
}
