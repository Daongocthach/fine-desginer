import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  findImportCycle,
  parseScriptExports,
  runScriptTarget,
  scriptImportGraph,
} from '../../hmi-core';
import {
  CreateProjectCodeDto,
  UpdateProjectCodeDto,
} from './dto/project-code.dto';

/** Where a code asset is used. */
export interface CodeUsage {
  /** `widget`: a widget action or legacy widget key; `screen`: a screen event handler; `startup`: the project's startup function. */
  kind: 'widget' | 'screen' | 'startup';
  widgetId: string | null;
  widgetName: string | null;
  screenId: string | null;
  screenName: string | null;
  /** Event handler id (screen usages). */
  handlerId?: string;
  /** Event that runs the function (`CLICK`, `TIMER`...); legacy keys report their converted event. */
  event: string | null;
  /** Called function; null for HTML. */
  function: string | null;
}

type CodeRow = { id: string; kind: string; name: string; source: string };

const SCRIPT_FUNCTION_IN_USE = 'SCRIPT_FUNCTION_IN_USE';
const SCRIPT_IN_USE = 'SCRIPT_IN_USE';
const SCRIPT_IMPORTED = 'SCRIPT_IMPORTED';

const LEGACY_EVENT: Record<string, string> = {
  onLoad: 'LOAD',
  onChange: 'VALUE_CHANGE',
  onClick: 'CLICK',
};

@Injectable()
export class ProjectCodeService {
  constructor(private readonly prisma: PrismaService) {}

  async list(projectId: string) {
    const [assets, usages] = await Promise.all([
      this.prisma.projectCodeAsset.findMany({
        where: { projectId },
        orderBy: { name: 'asc' },
      }),
      this.usages(projectId),
    ]);
    return assets.map((asset) => ({
      ...asset,
      usages: usages.get(asset.id) ?? [],
    }));
  }

  /**
   * Usages of every code asset of a project: RUN_SCRIPT widget actions,
   * screen event handlers, the project's startup function, and the legacy
   * widget keys (`scriptAssetId`, `htmlAssetId`) of widgets not migrated yet.
   */
  async usages(projectId: string): Promise<Map<string, CodeUsage[]>> {
    const [widgets, handlers, project] = await Promise.all([
      this.prisma.widget.findMany({
        where: { screen: { projectId } },
        select: {
          id: true,
          name: true,
          screenId: true,
          config: true,
          screen: { select: { name: true } },
          actions: {
            where: { action: 'RUN_SCRIPT' },
            select: { event: true, action: true, config: true },
          },
        },
      }),
      this.prisma.eventHandler.findMany({
        where: { projectId, action: 'RUN_SCRIPT', screenId: { not: null } },
        select: {
          id: true,
          event: true,
          action: true,
          config: true,
          screenId: true,
          screen: { select: { name: true } },
        },
      }),
      this.prisma.project.findUnique({
        where: { id: projectId },
        select: { startupScriptId: true, startupFunction: true },
      }),
    ]);
    const result = new Map<string, CodeUsage[]>();
    const add = (assetId: unknown, usage: CodeUsage) => {
      if (typeof assetId !== 'string' || !assetId) return;
      result.set(assetId, [...(result.get(assetId) ?? []), usage]);
    };
    for (const widget of widgets) {
      const base = {
        kind: 'widget' as const,
        widgetId: widget.id,
        widgetName: widget.name,
        screenId: widget.screenId,
        screenName: widget.screen.name,
      };
      const config = (widget.config ?? {}) as Record<string, unknown>;
      add(config.htmlAssetId, { ...base, event: null, function: null });
      if (typeof config.scriptAssetId === 'string')
        add(config.scriptAssetId, {
          ...base,
          event: LEGACY_EVENT[String(config.scriptEvent)] ?? 'CLICK',
          function:
            typeof config.scriptFunction === 'string'
              ? config.scriptFunction
              : null,
        });
      for (const action of widget.actions ?? []) {
        const target = runScriptTarget(action);
        if (target)
          add(target.assetId, {
            ...base,
            event: action.event,
            function: target.function,
          });
      }
    }
    for (const handler of handlers) {
      const target = runScriptTarget(handler);
      if (!target) continue;
      add(target.assetId, {
        kind: 'screen',
        widgetId: null,
        widgetName: null,
        screenId: handler.screenId,
        screenName: handler.screen?.name ?? null,
        handlerId: handler.id,
        event: handler.event,
        function: target.function,
      });
    }
    if (project?.startupScriptId && project.startupFunction)
      add(project.startupScriptId, {
        kind: 'startup',
        widgetId: null,
        widgetName: null,
        screenId: null,
        screenName: null,
        event: 'PROJECT_START',
        function: project.startupFunction,
      });
    return result;
  }

  async create(projectId: string, dto: CreateProjectCodeDto) {
    const name = dto.name.trim();
    if (dto.kind === 'SCRIPT') {
      const others = await this.scripts(projectId);
      this.assertScript({ id: '', name, source: dto.source }, others);
    }
    try {
      return await this.prisma.projectCodeAsset.create({
        data: { projectId, kind: dto.kind, name, source: dto.source },
      });
    } catch (error) {
      this.rethrow(error);
    }
  }

  async update(projectId: string, id: string, dto: UpdateProjectCodeDto) {
    const current = await this.prisma.projectCodeAsset.findFirst({
      where: { id, projectId },
    });
    if (!current) throw new NotFoundException('Code asset not found');
    if (current.kind !== dto.kind)
      throw new ConflictException('Code kind cannot be changed');
    const name = dto.name.trim();
    if (dto.kind === 'SCRIPT') {
      const others = (await this.scripts(projectId)).filter(
        (script) => script.id !== id,
      );
      const next = { id, name, source: dto.source };
      this.assertScript(next, others);
      if (!dto.force)
        await this.assertKeepsReferences(projectId, current, next, others);
    }
    try {
      const result = await this.prisma.projectCodeAsset.updateMany({
        where: { id, projectId, revision: dto.revision },
        data: { name, source: dto.source, revision: { increment: 1 } },
      });
      if (!result.count)
        throw new ConflictException(
          'Code was changed by another editor. Reload before saving.',
        );
      // A forced save that drops the startup function turns the startup script off.
      if (dto.kind === 'SCRIPT')
        await this.prisma.project.updateMany({
          where: {
            id: projectId,
            startupScriptId: id,
            startupFunction: {
              notIn: parseScriptExports(dto.source).functions.map(
                (fn) => fn.name,
              ),
            },
          },
          data: { startupScriptId: null, startupFunction: null },
        });
      return this.prisma.projectCodeAsset.findUniqueOrThrow({ where: { id } });
    } catch (error) {
      this.rethrow(error);
    }
  }

  async remove(projectId: string, id: string, force = false) {
    const asset = await this.prisma.projectCodeAsset.findFirst({
      where: { id, projectId },
    });
    if (!asset) throw new NotFoundException('Code asset not found');
    if (!force) {
      const usages = (await this.usages(projectId)).get(id) ?? [];
      const importers =
        asset.kind === 'SCRIPT'
          ? this.importersOf(asset, await this.scripts(projectId))
          : [];
      if (usages.length || importers.length)
        throw new ConflictException({
          message: usages.length
            ? 'This code is used by widgets, event handlers or the startup script. Delete it anyway with force.'
            : 'Other scripts import this script. Delete it anyway with force.',
          code: SCRIPT_IN_USE,
          usages,
          importedBy: importers.map((script) => script.name),
        });
    }
    try {
      await this.prisma.$transaction([
        this.prisma.project.updateMany({
          where: { id: projectId, startupScriptId: id },
          data: { startupScriptId: null, startupFunction: null },
        }),
        this.prisma.projectCodeAsset.deleteMany({
          where: { id, projectId },
        }),
      ]);
    } catch (error) {
      this.rethrow(error);
    }
    return { id };
  }

  private scripts(projectId: string): Promise<CodeRow[]> {
    return this.prisma.projectCodeAsset.findMany({
      where: { projectId, kind: 'SCRIPT' },
      select: { id: true, kind: true, name: true, source: true },
    });
  }

  /** 422 when the script does not parse, imports a missing script or closes an import cycle. */
  private assertScript(
    script: { id: string; name: string; source: string },
    others: readonly CodeRow[],
  ) {
    const analysis = parseScriptExports(script.source);
    if (analysis.syntaxError)
      throw new UnprocessableEntityException({
        message: `Syntax error at line ${analysis.syntaxError.line}, column ${analysis.syntaxError.column}: ${analysis.syntaxError.message}`,
        code: 'SCRIPT_SYNTAX_ERROR',
        line: analysis.syntaxError.line,
        column: analysis.syntaxError.column,
        error: analysis.syntaxError.message,
      });
    const self = { ...script, id: script.id || '__new__' };
    const all = [...others, self];
    const { edges, problems } = scriptImportGraph(all);
    const own = problems.find((problem) => problem.scriptName === self.name);
    if (own)
      throw new UnprocessableEntityException({
        message: own.message,
        code: own.code,
        specifier: own.specifier,
      });
    const cycle = findImportCycle(edges, [self.id]);
    if (cycle) {
      const names = cycle.map(
        (id) => all.find((item) => item.id === id)?.name ?? id,
      );
      throw new UnprocessableEntityException({
        message: `Import cycle: ${names.join(' → ')}`,
        code: 'SCRIPT_IMPORT_CYCLE',
        cycle: names,
      });
    }
  }

  /**
   * 409 when the new version drops a function an action still calls, or
   * renames a script other scripts import. Sent again with `force`, the save
   * goes through and the affected actions show a warning.
   */
  private async assertKeepsReferences(
    projectId: string,
    current: CodeRow,
    next: { id: string; name: string; source: string },
    others: readonly CodeRow[],
  ) {
    const exported = new Set(
      parseScriptExports(next.source).functions.map((fn) => fn.name),
    );
    const usages = (await this.usages(projectId)).get(current.id) ?? [];
    const broken = usages.filter(
      (usage) => usage.function && !exported.has(usage.function),
    );
    if (broken.length)
      throw new ConflictException({
        message: `Functions still in use would be removed: ${[...new Set(broken.map((usage) => usage.function))].join(', ')}`,
        code: SCRIPT_FUNCTION_IN_USE,
        missing: [...new Set(broken.map((usage) => usage.function))],
        usages: broken,
      });
    if (next.name !== current.name) {
      const importers = this.importersOf(current, others);
      if (importers.length)
        throw new ConflictException({
          message: `Other scripts import "${current.name}": ${importers.map((script) => script.name).join(', ')}`,
          code: SCRIPT_IMPORTED,
          importedBy: importers.map((script) => script.name),
        });
    }
  }

  /** Scripts whose local imports resolve to `asset`. */
  private importersOf(asset: CodeRow, scripts: readonly CodeRow[]): CodeRow[] {
    const all = scripts.some((script) => script.id === asset.id)
      ? scripts
      : [...scripts, asset];
    const { edges } = scriptImportGraph(all);
    return all.filter(
      (script) =>
        script.id !== asset.id &&
        (edges.get(script.id) ?? []).includes(asset.id),
    );
  }

  private rethrow(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2003'
    )
      throw new ConflictException('Unlink widgets before deleting this code');
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    )
      throw new ConflictException('Code name already exists in this project');
    throw error;
  }
}
