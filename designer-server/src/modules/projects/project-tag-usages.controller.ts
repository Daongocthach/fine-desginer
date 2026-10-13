import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { PrismaService } from '../../database/prisma.service';
import { collectTagUsages } from './project-tag-usages';

@ApiTags('Projects')
@ApiBearerAuth()
@Controller('projects/:projectId/tag-usages')
export class ProjectTagUsagesController {
  constructor(private readonly prisma: PrismaService) {}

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
