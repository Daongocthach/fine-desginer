import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { TagValuesService } from '../datasources/tag-values.service';
import { TagWriteService } from '../datasources/tag-write.service';
import {
  runStartupScript,
  StartupScriptError,
  type StartupLogLevel,
  type StartupScriptHost,
} from './startup-script.sandbox';

export const STARTUP_LOG_LIMIT = 200;
const STARTUP_LOG_LENGTH = 2_000;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface StartupRunLog {
  level: StartupLogLevel;
  message: string;
  at: string;
}

/** Last run of a project's startup script, kept in memory until the next one. */
export interface StartupRun {
  status: 'RUNNING' | 'DONE' | 'FAILED' | 'STOPPED';
  scriptId: string;
  scriptName: string;
  function: string;
  startedAt: string;
  finishedAt: string | null;
  error: string | null;
  logs: StartupRunLog[];
}

/**
 * Runs the startup function of a project once when the project starts (and
 * when the server boots with the project running), on the server: one run
 * per project however many runtimes are open. Stopping the project stops a
 * run that is still going. Uses the current saved scripts, like the other
 * server-side features (connections, alarms), not a published release.
 */
@Injectable()
export class StartupScriptsService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(StartupScriptsService.name);
  private readonly runs = new Map<string, StartupRun>();
  private readonly controllers = new Map<string, AbortController>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly values: TagValuesService,
    private readonly writer: TagWriteService,
  ) {}

  onApplicationBootstrap(): void {
    void this.startRunningProjects().catch((error: unknown) =>
      this.logger.warn(`Startup scripts not started: ${String(error)}`),
    );
  }

  onModuleDestroy(): void {
    for (const controller of this.controllers.values()) controller.abort();
  }

  lastRun(projectId: string): StartupRun | null {
    return this.runs.get(projectId) ?? null;
  }

  /** Starts the run when a project starts; stops it when the project stops. */
  statusChanged(projectId: string, status: string): void {
    if (status === 'RUNNING')
      void this.run(projectId).catch((error: unknown) =>
        this.logger.warn(
          `Startup script of project ${projectId} not run: ${String(error)}`,
        ),
      );
    else this.stop(projectId);
  }

  stop(projectId: string): void {
    this.controllers.get(projectId)?.abort();
  }

  /** Runs the startup function of a project; resolves when the run ends. */
  async run(projectId: string): Promise<StartupRun | null> {
    this.stop(projectId);
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        name: true,
        status: true,
        startupScriptId: true,
        startupFunction: true,
      },
    });
    if (
      !project ||
      project.status !== 'RUNNING' ||
      !project.startupScriptId ||
      !project.startupFunction
    ) {
      this.runs.delete(projectId);
      return null;
    }
    const scripts = await this.prisma.projectCodeAsset.findMany({
      where: { projectId, kind: 'SCRIPT' },
      select: { id: true, name: true, source: true },
    });
    const entry = scripts.find(
      (script) => script.id === project.startupScriptId,
    );
    const record: StartupRun = {
      status: 'RUNNING',
      scriptId: project.startupScriptId,
      scriptName: entry?.name ?? '',
      function: project.startupFunction,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      error: null,
      logs: [],
    };
    const controller = new AbortController();
    this.runs.set(projectId, record);
    this.controllers.set(projectId, controller);
    this.logger.log(
      `Startup script ${record.scriptName}#${record.function} of project ${projectId} started`,
    );
    try {
      await runStartupScript({
        scripts,
        entryId: project.startupScriptId,
        functionName: project.startupFunction,
        project: { id: project.id, name: project.name },
        host: this.host(projectId, record),
        signal: controller.signal,
      });
      record.status = 'DONE';
    } catch (error) {
      record.status = controller.signal.aborted ? 'STOPPED' : 'FAILED';
      record.error =
        error instanceof StartupScriptError || error instanceof Error
          ? error.message
          : String(error);
      if (record.status === 'FAILED')
        this.logger.warn(
          `Startup script of project ${projectId} failed: ${record.error}`,
        );
    } finally {
      record.finishedAt = new Date().toISOString();
      if (this.controllers.get(projectId) === controller)
        this.controllers.delete(projectId);
    }
    return record;
  }

  private async startRunningProjects() {
    const projects = await this.prisma.project.findMany({
      where: {
        status: 'RUNNING',
        startupScriptId: { not: null },
        startupFunction: { not: null },
      },
      select: { id: true },
    });
    for (const project of projects) this.statusChanged(project.id, 'RUNNING');
  }

  private host(projectId: string, record: StartupRun): StartupScriptHost {
    const read = async (tagId: string) => {
      await this.writer.assertServerTag(projectId, tagId);
      const response = await this.values.read(projectId, {
        tagIds: [tagId],
        mode: 'live',
        consumer: 'runtime',
      });
      return response.values[tagId]?.value ?? null;
    };
    const tagId = (value: string) => {
      if (!UUID_RE.test(value))
        throw new Error(`"${value}" is not a tag id of this project`);
      return value;
    };
    const options = { source: 'startup-script' as const };
    return {
      readTag: async (id) => read(tagId(id)),
      writeTag: async (id, value) => {
        await this.writer.write(
          projectId,
          { tagId: tagId(id), value, consumer: 'runtime' },
          undefined,
          options,
        );
      },
      getVar: async (name) =>
        read(await this.writer.variableId(projectId, name)),
      setVar: async (name, value) => {
        await this.writer.writeVariable(
          projectId,
          { name, value, consumer: 'runtime' },
          undefined,
          options,
        );
      },
      log: (level, message) => {
        if (record.logs.length >= STARTUP_LOG_LIMIT) return;
        record.logs.push({
          level,
          message: message.slice(0, STARTUP_LOG_LENGTH),
          at: new Date().toISOString(),
        });
      },
    };
  }
}
