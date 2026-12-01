import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { UserThrottlerGuard } from '../../common/guards/user-throttler.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { AgentConversationsService } from './agent-conversations.service';
import { DesignerAgentService } from './designer-agent.service';
import { ValidateAgentDesignDto } from './dto/validate-agent-design.dto';
import { ApplyAgentProposalDto } from './dto/agent-design-operation.dto';
import {
  CreateAgentConversationDto,
  RenameAgentConversationDto,
} from './dto/agent-conversation.dto';
import { ChatAgentDto } from './dto/chat-agent.dto';

@ApiTags('Designer Agent')
@ApiBearerAuth()
@Controller('designer-agent/screens')
export class DesignerAgentController {
  constructor(
    private readonly service: DesignerAgentService,
    private readonly conversations: AgentConversationsService,
  ) {}

  @Get(':id/settings')
  @ProjectAccess(ProjectPermission.VIEW, 'screen')
  settings(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.settings(id);
  }

  /** Remaining quota of the AI provider accounts behind 9Router. */
  @Get(':id/usage')
  @ProjectAccess(ProjectPermission.VIEW, 'screen')
  usage(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.usage(id);
  }

  /** The current user's conversations in the screen's project, most recent first. */
  @Get(':id/conversations')
  @ProjectAccess(ProjectPermission.EDIT, 'screen')
  async listConversations(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    const owner = await this.conversations.ownerOf(id, user.id);
    const conversations = await this.conversations.list(owner);
    const running = new Set(
      this.service
        .runningConversations(owner.projectId, user.id)
        .map((item) => item.conversationId),
    );
    return conversations.map((conversation) => ({
      ...conversation,
      running: running.has(conversation.id),
    }));
  }

  @Post(':id/conversations')
  @ProjectAccess(ProjectPermission.EDIT, 'screen')
  async createConversation(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateAgentConversationDto,
  ) {
    const conversation = await this.conversations.create(
      await this.conversations.ownerOf(id, user.id),
      dto.title,
    );
    return { ...conversation, running: false };
  }

  @Patch(':id/conversations/:conversationId')
  @ProjectAccess(ProjectPermission.EDIT, 'screen')
  async renameConversation(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: RenameAgentConversationDto,
  ) {
    return this.conversations.rename(
      await this.conversations.ownerOf(id, user.id),
      conversationId,
      dto.title,
    );
  }

  @Delete(':id/conversations/:conversationId')
  @ProjectAccess(ProjectPermission.EDIT, 'screen')
  async deleteConversation(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @CurrentUser() user: AuthUser,
  ) {
    const owner = await this.conversations.ownerOf(id, user.id);
    await this.conversations.assertOwned(owner, conversationId);
    // Stop a request in progress so it does not write into a deleted conversation.
    this.service.cancelConversation(owner.projectId, user.id, conversationId);
    return this.conversations.remove(owner, conversationId);
  }

  @Get(':id/conversations/:conversationId/messages')
  @ProjectAccess(ProjectPermission.EDIT, 'screen')
  messages(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.messages(id, user.id, conversationId);
  }

  @Post(':id/chat')
  @ProjectAccess(ProjectPermission.EDIT, 'screen')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  chat(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: ChatAgentDto,
  ) {
    return this.service.chat(id, user.id, dto);
  }

  @Post(':id/chat/jobs')
  @HttpCode(202)
  @ProjectAccess(ProjectPermission.EDIT, 'screen')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  submit(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: ChatAgentDto,
  ) {
    return this.service.submit(id, user.id, dto);
  }

  @Get(':id/chat/:requestId/job')
  @ProjectAccess(ProjectPermission.EDIT, 'screen')
  job(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.job(id, user.id, requestId);
  }

  @Post(':id/chat/:requestId/cancel')
  @ProjectAccess(ProjectPermission.EDIT, 'screen')
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.cancel(id, user.id, requestId);
  }

  /** Tool steps of a request in progress, polled by the chat panel. */
  @Get(':id/chat/:requestId/progress')
  @ProjectAccess(ProjectPermission.EDIT, 'screen')
  progress(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.progress(id, user.id, requestId);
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
    @CurrentUser() user: AuthUser,
    @Body() proposal: ApplyAgentProposalDto,
  ) {
    return this.service.apply(id, user.id, proposal);
  }
}
