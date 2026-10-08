import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Sse,
} from '@nestjs/common';

import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { CreateProjectMemberDto } from './dto/create-project-member.dto';
import { FindProjectMemberCandidatesDto } from './dto/find-project-member-candidates.dto';
import { UpdateProjectMemberDto } from './dto/update-project-member.dto';
import { ProjectMembersService } from './project-members.service';
import { ProjectPresenceService } from './project-presence.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthUser } from '../../common/interfaces/auth-user.interface';

@ApiTags('Project Members')
@ApiBearerAuth()
@Controller('projects/:projectId/members')
export class ProjectMembersController {
  constructor(
    private readonly service: ProjectMembersService,
    private readonly presence: ProjectPresenceService,
  ) {}

  @Sse('presence')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  streamPresence(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @CurrentUser() user: AuthUser,
    @Headers('x-presence-client-id') clientId?: string,
  ) {
    const normalizedClientId =
      typeof clientId === 'string' && /^[a-zA-Z0-9-]{1,128}$/.test(clientId)
        ? clientId
        : user.sessionId;
    return this.presence.connect(
      projectId,
      user.id,
      `${user.id}:${normalizedClientId}`,
    );
  }

  @Get()
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  findAll(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.service.findAll(projectId);
  }

  @Get('candidates')
  @ProjectAccess(ProjectPermission.ADMIN, 'project', {
    allowMemberManagers: true,
  })
  candidates(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: FindProjectMemberCandidatesDto,
  ) {
    return this.service.findCandidates(projectId, query.search);
  }

  @Post()
  @ProjectAccess(ProjectPermission.ADMIN, 'project', {
    allowMemberManagers: true,
  })
  create(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateProjectMemberDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.create(projectId, dto, user);
  }

  @Patch(':memberId')
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  update(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: UpdateProjectMemberDto,
  ) {
    return this.service.update(projectId, memberId, dto);
  }

  @Delete(':memberId')
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  remove(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ) {
    return this.service.remove(projectId, memberId);
  }
}
