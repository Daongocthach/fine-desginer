import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { validate } from 'class-validator';
import { PrismaService } from '../../database/prisma.service';
import { ProjectCodeService } from './project-code.service';
import { CreateProjectCodeDto } from './dto/project-code.dto';

describe('ProjectCodeService', () => {
  const asset = {
    id: 'asset',
    projectId: 'project',
    kind: 'HTML',
    name: 'card',
    source: '<p>Card</p>',
    revision: 1,
  };
  const script = {
    id: 'script',
    projectId: 'project',
    kind: 'SCRIPT',
    name: 'pumps/start.js',
    source: 'export function main(ctx) {}\nexport const stop = () => {}',
    revision: 1,
  };
  const code = {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUniqueOrThrow: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
    deleteMany: jest.fn(),
  };
  const widget = { findMany: jest.fn() };
  const eventHandler = { findMany: jest.fn() };
  const project = { findUnique: jest.fn(), updateMany: jest.fn() };
  const service = new ProjectCodeService({
    projectCodeAsset: code,
    widget,
    eventHandler,
    project,
    $transaction: jest.fn((steps: unknown[]) => Promise.all(steps)),
  } as unknown as PrismaService);
  const widgetUsing = (
    actions: unknown[],
    config: Record<string, unknown> = {},
  ) => ({
    id: 'w',
    name: 'Widget',
    screenId: 's',
    screen: { name: 'Main' },
    config,
    actions,
  });
  const runScript = (fn: string, assetId = script.id) => ({
    event: 'CLICK',
    action: 'RUN_SCRIPT',
    config: { assetId, function: fn },
  });
  /** Scripts of the project; `findMany` with `kind: SCRIPT` returns them. */
  const withScripts = (...rows: Array<typeof script>) =>
    code.findMany.mockImplementation(
      ({ where }: { where: { kind?: string } }) =>
        Promise.resolve(where.kind === 'SCRIPT' ? rows : [asset, ...rows]),
    );

  beforeEach(() => {
    jest.resetAllMocks();
    code.findMany.mockResolvedValue([asset]);
    widget.findMany.mockResolvedValue([]);
    eventHandler.findMany.mockResolvedValue([]);
    project.findUnique.mockResolvedValue(null);
  });

  it('lists actual widget usages in a project', async () => {
    widget.findMany.mockResolvedValue([
      widgetUsing([], { htmlAssetId: asset.id }),
    ]);
    const result = await service.list('project');
    expect(result[0].usages).toEqual([
      {
        kind: 'widget',
        widgetId: 'w',
        widgetName: 'Widget',
        screenId: 's',
        screenName: 'Main',
        event: null,
        function: null,
      },
    ]);
    expect(code.findMany).toHaveBeenCalledWith({
      where: { projectId: 'project' },
      orderBy: { name: 'asc' },
    });
  });

  it('counts RUN_SCRIPT actions, legacy keys, event handlers and the startup function as usages', async () => {
    code.findMany.mockResolvedValue([script]);
    widget.findMany.mockResolvedValue([
      widgetUsing(
        [runScript('main'), { ...runScript('stop'), event: 'LOAD' }],
        {
          scriptAssetId: script.id,
          scriptFunction: 'main',
          scriptEvent: 'onChange',
        },
      ),
    ]);
    eventHandler.findMany.mockResolvedValue([
      {
        id: 'h',
        event: 'TIMER',
        action: 'RUN_SCRIPT',
        config: { assetId: script.id, function: 'main' },
        screenId: 's',
        screen: { name: 'Main' },
      },
    ]);
    project.findUnique.mockResolvedValue({
      startupScriptId: script.id,
      startupFunction: 'main',
    });
    const [result] = await service.list('project');
    expect(
      result.usages.map(
        (usage) => `${usage.kind}:${usage.event}:${usage.function}`,
      ),
    ).toEqual([
      'widget:VALUE_CHANGE:main',
      'widget:CLICK:main',
      'widget:LOAD:stop',
      'screen:TIMER:main',
      'startup:PROJECT_START:main',
    ]);
  });

  it('creates persistent code with a trimmed name', async () => {
    await service.create('project', {
      kind: 'HTML',
      name: ' card ',
      source: '<p>Card</p>',
    });
    expect(code.create).toHaveBeenCalledWith({
      data: {
        projectId: 'project',
        kind: 'HTML',
        name: 'card',
        source: '<p>Card</p>',
      },
    });
  });

  it('rejects updating code from another project', async () => {
    code.findFirst.mockResolvedValue(null);
    await expect(service.update('other', asset.id, asset)).rejects.toThrow(
      NotFoundException,
    );
    expect(code.updateMany).not.toHaveBeenCalled();
  });

  it('rejects stale edits', async () => {
    code.findFirst.mockResolvedValue(asset);
    code.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.update('project', asset.id, asset)).rejects.toThrow(
      ConflictException,
    );
  });

  it('updates by revision and keeps identity', async () => {
    code.findFirst.mockResolvedValue(asset);
    code.updateMany.mockResolvedValue({ count: 1 });
    code.findUniqueOrThrow.mockResolvedValue({ ...asset, revision: 2 });
    expect(await service.update('project', asset.id, asset)).toMatchObject({
      id: asset.id,
      revision: 2,
    });
    expect(code.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: asset.id, projectId: 'project', revision: 1 },
      }),
    );
  });

  describe('script validation on save', () => {
    beforeEach(() => {
      code.findFirst.mockResolvedValue(script);
      code.updateMany.mockResolvedValue({ count: 1 });
      code.findUniqueOrThrow.mockResolvedValue({ ...script, revision: 2 });
      withScripts(script);
    });

    it('rejects a syntax error with its line and column (422)', async () => {
      const error = await service
        .update('project', script.id, {
          ...script,
          source: 'export function main(ctx) {\n  const = 1\n}',
        })
        .catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(UnprocessableEntityException);
      expect(
        (error as UnprocessableEntityException).getResponse(),
      ).toMatchObject({ code: 'SCRIPT_SYNTAX_ERROR', line: 2, column: 9 });
      expect(code.updateMany).not.toHaveBeenCalled();
    });

    it('renaming main to run while an action calls main: 409, then 200 with force', async () => {
      widget.findMany.mockResolvedValue([widgetUsing([runScript('main')])]);
      const renamed = {
        ...script,
        source: 'export function run(ctx) {}\nexport const stop = () => {}',
      };
      const error = await service
        .update('project', script.id, renamed)
        .catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(ConflictException);
      expect((error as ConflictException).getResponse()).toMatchObject({
        code: 'SCRIPT_FUNCTION_IN_USE',
        missing: ['main'],
        usages: [
          expect.objectContaining({
            widgetId: 'w',
            screenId: 's',
            function: 'main',
          }),
        ],
      });
      expect(code.updateMany).not.toHaveBeenCalled();
      await expect(
        service.update('project', script.id, { ...renamed, force: true }),
      ).resolves.toMatchObject({ revision: 2 });
      expect(code.updateMany).toHaveBeenCalledTimes(1);
    });

    it('imports: a missing script or a cycle is rejected (422)', async () => {
      const utils = {
        ...script,
        id: 'utils',
        name: 'utils.js',
        source:
          "import { main } from './pumps/start.js'\nexport const fmt = () => ''",
      };
      withScripts(script, utils);
      await expect(
        service.update('project', script.id, {
          ...script,
          source:
            "import { x } from './missing.js'\nexport function main() {}\nexport const stop = () => {}",
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: 'SCRIPT_IMPORT_NOT_FOUND' }),
      });
      await expect(
        service.update('project', script.id, {
          ...script,
          source:
            "import { fmt } from '../utils.js'\nexport function main() {}\nexport const stop = () => {}",
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({
          code: 'SCRIPT_IMPORT_CYCLE',
          cycle: ['pumps/start.js', 'utils.js', 'pumps/start.js'],
        }),
      });
      await expect(
        service.update('project', script.id, {
          ...script,
          source:
            "import x from 'lodash'\nexport function main() {}\nexport const stop = () => {}",
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: 'SCRIPT_IMPORT_INVALID' }),
      });
    });

    it('renaming a script other scripts import: 409 unless forced', async () => {
      const utils = {
        ...script,
        id: 'utils',
        name: 'utils.js',
        source:
          "import { main } from './pumps/start.js'\nexport const fmt = () => ''",
      };
      withScripts(script, utils);
      await expect(
        service.update('project', script.id, {
          ...script,
          name: 'pumps/begin.js',
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({
          code: 'SCRIPT_IMPORTED',
          importedBy: ['utils.js'],
        }),
      });
    });
  });

  it('blocks deletion of referenced code unless forced', async () => {
    code.findFirst.mockResolvedValue(asset);
    widget.findMany.mockResolvedValue([
      widgetUsing([], { htmlAssetId: asset.id }),
    ]);
    await expect(service.remove('project', asset.id)).rejects.toThrow(
      ConflictException,
    );
    expect(code.deleteMany).not.toHaveBeenCalled();
    await service.remove('project', asset.id, true);
    expect(code.deleteMany).toHaveBeenCalledWith({
      where: { id: asset.id, projectId: 'project' },
    });
  });

  it('blocks deletion of a script used by an action (409)', async () => {
    code.findFirst.mockResolvedValue(script);
    withScripts(script);
    widget.findMany.mockResolvedValue([widgetUsing([runScript('main')])]);
    await expect(service.remove('project', script.id)).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'SCRIPT_IN_USE' }),
    });
  });

  it('deletes unused code within the project', async () => {
    code.findFirst.mockResolvedValue(asset);
    await service.remove('project', asset.id);
    expect(code.deleteMany).toHaveBeenCalledWith({
      where: { id: asset.id, projectId: 'project' },
    });
  });

  it('validates kind, whitespace names, source size', async () => {
    const dto = Object.assign(new CreateProjectCodeDto(), {
      kind: 'PYTHON',
      name: '   ',
      source: 'x'.repeat(100001),
    });
    expect((await validate(dto)).map((error) => error.property)).toEqual(
      expect.arrayContaining(['kind', 'name', 'source']),
    );
  });
});
