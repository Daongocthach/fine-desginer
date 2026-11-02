import {
  BadRequestException,
  ConflictException,
  Injectable,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { parseScriptExports } from '../../hmi-core';
import { StartupScriptsService } from '../startup-scripts/startup-scripts.service';
import { UpdateProjectStartupDto } from './dto/project-startup.dto';

/** The project's startup function (one per project) and its last run. */
@Injectable()
export class ProjectStartupService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly startupScripts?: StartupScriptsService,
  ) {}

  async get(projectId: string) {
    const project = await this.prisma.project.findUniqueOrThrow({
      where: { id: projectId },
      select: { startupScriptId: true, startupFunction: true },
    });
    return {
      scriptId: project.startupScriptId,
      function: project.startupFunction,
      run: this.startupScripts?.lastRun(projectId) ?? null,
    };
  }

  /** Sets (or with nulls, clears) the startup function; it runs at the next project start. */
  async update(projectId: string, dto: UpdateProjectStartupDto) {
    const scriptId = dto.scriptId ?? null;
    const fn = dto.function ?? null;
    if (!scriptId !== !fn)
      throw new BadRequestException(
        'scriptId and function are set or cleared together',
      );
    if (scriptId && fn) {
      const script = await this.prisma.projectCodeAsset.findFirst({
        where: { id: scriptId, projectId, kind: 'SCRIPT' },
        select: { name: true, source: true },
      });
      if (!script)
        throw new BadRequestException(
          'scriptId must be a script of this project',
        );
      const exported = parseScriptExports(script.source).functions;
      if (!exported.some((item) => item.name === fn))
        throw new BadRequestException(
          `${script.name} does not export a function "${fn}"`,
        );
    }
    await this.prisma.project.update({
      where: { id: projectId },
      data: { startupScriptId: scriptId, startupFunction: fn },
    });
    return this.get(projectId);
  }

  /** Runs the startup function again now; only while the project is running. */
  async runNow(projectId: string) {
    const project = await this.prisma.project.findUniqueOrThrow({
      where: { id: projectId },
      select: { status: true, startupScriptId: true },
    });
    if (project.status !== 'RUNNING')
      throw new ConflictException({
        message: 'Start the project to run its startup script',
        code: 'PROJECT_NOT_RUNNING',
      });
    if (!project.startupScriptId)
      throw new ConflictException({
        message: 'The project has no startup script',
        code: 'NO_STARTUP_SCRIPT',
      });
    this.startupScripts?.statusChanged(projectId, 'RUNNING');
    return this.get(projectId);
  }
}
