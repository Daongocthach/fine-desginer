import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ApplyMcpDraftDto } from './dto/apply-mcp-draft.dto';
import { McpToolsService } from './mcp-tools.service';

/** The signed-in user's pending MCP draft of a screen, reviewed in the web editor. */
@ApiTags('MCP drafts')
@ApiBearerAuth()
@Controller('mcp-drafts/screens')
export class McpDraftsController {
  constructor(private readonly tools: McpToolsService) {}

  @Get(':id')
  @ProjectAccess(ProjectPermission.EDIT, 'screen')
  pending(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tools.pendingProposal(user.id, id);
  }

  @Post(':id/apply')
  @ProjectAccess(ProjectPermission.EDIT, 'screen')
  apply(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: ApplyMcpDraftDto,
  ) {
    return this.tools.applyPending(user, id, dto.draftRevision);
  }

  @Delete(':id')
  @ProjectAccess(ProjectPermission.EDIT, 'screen')
  discard(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tools.discardPending(user.id, id);
  }
}
