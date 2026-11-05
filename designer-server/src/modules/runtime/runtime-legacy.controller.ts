import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { PrismaService } from '../../database/prisma.service';

/**
 * Runtime bundles built before runtime auth was removed (2026-11-05) still ask
 * these at start-up and stop on a 404. They now get the public answer: no
 * sign-in screen, no registration, an anonymous viewer that may write. Remove
 * once every project has been republished.
 */
@ApiTags('Runtime')
@Public()
@Controller('runtime/:projectId')
export class RuntimeLegacyController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('access')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Legacy: runtime is public (for runtime bundles of older releases)',
    deprecated: true,
  })
  async access(@Param('projectId', ParseUUIDPipe) projectId: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, name: true },
    });
    if (!project) throw new NotFoundException('Project not found');
    return {
      projectId: project.id,
      projectName: project.name,
      loginScreenId: null,
      allowRegister: false,
      requireApproval: false,
    };
  }

  @Get('viewer')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Legacy: anonymous viewer with full access (older runtime bundles)',
    deprecated: true,
  })
  viewer(@Param('projectId', ParseUUIDPipe) _projectId: string) {
    return {
      kind: 'anonymous' as const,
      roleId: null,
      role: null,
      permissions: ['tags.write', 'alarms.ack'],
      canWrite: true,
    };
  }
}
