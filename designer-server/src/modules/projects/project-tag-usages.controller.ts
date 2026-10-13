import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { IsUUID } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ProjectTagReplaceService } from './project-tag-replace.service';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { PrismaService } from '../../database/prisma.service';
import { collectTagUsages } from './project-tag-usages';

export class ReplaceTagDto {
  @IsUUID()
  fromTagId!: string;

  @IsUUID()
  toTagId!: string;
}

@ApiTags('Projects')
@ApiBearerAuth()
@Controller('projects/:projectId/tag-usages')
export class ProjectTagUsagesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly replacer: ProjectTagReplaceService,
  ) {}

  @Post('replace')
  @HttpCode(HttpStatus.OK)
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  @ApiOperation({
    summary:
      'Replaces a tag by another on every screen and event handler of the project',
  })
  replace(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: ReplaceTagDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.replacer.replace(projectId, dto.fromTagId, dto.toTagId, {
      id: user.id,
      name: user.username,
    });
  }

  @Get()
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  @ApiOperation({
    summary:
      'Where each tag of the project is used, broken tag references and unused tags',
  })
  async list(@Param('projectId', ParseUUIDPipe) projectId: string) {
    const [tags, screens, widgets, handlers] = await this.prisma.$transaction([
      this.prisma.tag.findMany({
        where: { projectId },
        select: { id: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.screen.findMany({
        where: { projectId },
        select: { id: true, name: true },
      }),
      this.prisma.widget.findMany({
        where: { screen: { projectId } },
        select: {
          id: true,
          name: true,
          type: true,
          screenId: true,
          config: true,
          bindings: {
            select: {
              tagId: true,
              property: true,
              bindingType: true,
              config: true,
            },
          },
          actions: {
            select: { event: true, action: true, target: true, config: true },
          },
        },
      }),
      this.prisma.eventHandler.findMany({
        where: { projectId },
        select: {
          id: true,
          screenId: true,
          event: true,
          action: true,
          target: true,
          config: true,
        },
      }),
    ]);
    return collectTagUsages(
      tags.map((tag) => tag.id),
      screens,
      widgets,
      handlers,
    );
  }
}
