import { Module } from '@nestjs/common';
import { ProjectMembersController } from './project-members.controller';
import { ProjectMembersService } from './project-members.service';
import { ProjectPresenceService } from './project-presence.service';
@Module({
  controllers: [ProjectMembersController],
  providers: [ProjectMembersService, ProjectPresenceService],
})
export class ProjectMembersModule {}
