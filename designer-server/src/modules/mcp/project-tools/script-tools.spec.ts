import { BadRequestException, ConflictException } from '@nestjs/common';
import type { PrismaService } from '../../../database/prisma.service';
import type { ProjectCodeService } from '../../projects/project-code.service';
import type { ProjectStartupService } from '../../projects/project-startup.service';
import type { McpProjectToolContext } from './project-tool.types';
import { ScriptProjectTools } from './script-tools';

const projectId = '10000000-0000-4000-8000-000000000001';
const scriptId = '30000000-0000-4000-8000-000000000001';

const ctx: McpProjectToolContext = {
  user: {
    id: 'user-1',
    username: 'engineer',
    role: 'ENGINEER',
    permissions: ['designer.access'],
    sessionId: 'pat:t',
  },
  tokenId: 't',
  projectId,
};

function setup() {
  const asset = {
    id: scriptId,
    projectId,
    kind: 'SCRIPT',
    name: 'pumps/start.js',
    revision: 3,
    source: [
      'export async function startPump(ctx) {',
      '  const x = 1;',
      '  ctx.log("start", x);',
      '}',
      'export function stopPump(ctx) {',
      '  ctx.log("stop");',
      '}',
    ].join('\n'),
    usages: [
      {
        kind: 'widget' as const,
        widgetId: 'w1',
        widgetName: 'BtnStart',
        screenId: 's1',
        screenName: 'Main',
        event: 'CLICK',
        function: 'startPump',
      },
    ],
  };

  const prisma = {
    projectCodeAsset: {
      findMany: jest.fn().mockResolvedValue([asset]),
      findUnique: jest.fn().mockResolvedValue({ name: asset.name }),
    },
  };
  const projectCode = {
    list: jest.fn().mockResolvedValue([asset]),
    create: jest.fn().mockImplementation((_pid, dto) =>
      Promise.resolve({
        id: '30000000-0000-4000-8000-000000000002',
        projectId,
        revision: 1,
        ...dto,
      }),
    ),
    update: jest.fn().mockImplementation((_pid, id, dto) =>
      Promise.resolve({
        id,
        projectId,
        kind: dto.kind,
        name: dto.name,
        source: dto.source,
        revision: dto.revision + 1,
      }),
    ),
    remove: jest.fn().mockResolvedValue({ id: scriptId }),
  };
  const projectStartup = {
    get: jest.fn().mockResolvedValue({
      scriptId,
      function: 'startPump',
      run: null,
    }),
    update: jest.fn().mockImplementation((_pid, dto) =>
      Promise.resolve({
        scriptId: dto.scriptId ?? null,
        function: dto.function ?? null,
        run: null,
      }),
    ),
    runNow: jest.fn().mockResolvedValue({
      scriptId,
      function: 'startPump',
      run: { status: 'RUNNING' },
    }),
  };

  const group = new ScriptProjectTools(
    prisma as unknown as PrismaService,
    projectCode as unknown as ProjectCodeService,
    projectStartup as unknown as ProjectStartupService,
  );
  const tool = (name: string) => {
    const found = group.tools.find((item) => item.name === name);
    if (!found) throw new Error(`Missing tool ${name}`);
    return found;
  };
  return { asset, prisma, projectCode, projectStartup, tool };
}

describe('ScriptProjectTools', () => {
  it('list_scripts omits source and summarizes functions and usages', async () => {
    const { tool } = setup();
    const list = (await tool('list_scripts').run(ctx, { projectId })) as Array<
      Record<string, unknown>
    >;
    expect(list).toEqual([
      {
        id: scriptId,
        kind: 'SCRIPT',
        name: 'pumps/start.js',
        revision: 3,
        functions: ['startPump', 'stopPump'],
        usages: { count: 1, widget: 1, screen: 0, startup: 0 },
      },
    ]);
    expect(list[0]).not.toHaveProperty('source');
  });

  it('read_script resolves by name without .js and returns source + usages', async () => {
    const { tool, asset } = setup();
    const res = (await tool('read_script').run(ctx, {
      projectId,
      script: 'pumps/start',
    })) as Record<string, unknown>;
    expect(res).toMatchObject({
      id: scriptId,
      name: 'pumps/start.js',
      revision: 3,
      source: asset.source,
      usages: asset.usages,
    });
  });

  it('write_script creates when script is omitted and updates when revision matches', async () => {
    const { tool, projectCode } = setup();
    const created = await tool('write_script').run(ctx, {
      projectId,
      name: 'utils/fmt.js',
      source: 'export function fmt(x) { return String(x); }',
    });
    expect(projectCode.create).toHaveBeenCalledWith(projectId, {
      kind: 'SCRIPT',
      name: 'utils/fmt.js',
      source: 'export function fmt(x) { return String(x); }',
    });
    expect(created).toMatchObject({ revision: 1, functions: ['fmt'] });

    const updated = await tool('write_script').run(ctx, {
      projectId,
      script: 'pumps/start.js',
      revision: 3,
      source: 'export function startPump(ctx) { ctx.log("v2"); }',
    });
    expect(projectCode.update).toHaveBeenCalledWith(projectId, scriptId, {
      kind: 'SCRIPT',
      name: 'pumps/start.js',
      source: 'export function startPump(ctx) { ctx.log("v2"); }',
      revision: 3,
      force: false,
    });
    expect(updated).toMatchObject({
      id: scriptId,
      revision: 4,
      functions: ['startPump'],
    });
  });

  it('write_script rejects missing or mismatched revision with read_script guidance', async () => {
    const { tool, projectCode } = setup();
    await expect(
      tool('write_script').run(ctx, {
        projectId,
        script: scriptId,
        source: 'export function a() {}',
      }),
    ).rejects.toThrow(/revision.*read_script/i);

    await expect(
      tool('write_script').run(ctx, {
        projectId,
        script: scriptId,
        revision: 2,
        source: 'export function a() {}',
      }),
    ).rejects.toThrow(/đọc lại bằng read_script/);
    expect(projectCode.update).not.toHaveBeenCalled();

    // Concurrent race inside ProjectCodeService.update also asks to re-read.
    projectCode.update.mockRejectedValueOnce(
      new ConflictException(
        'Code was changed by another editor. Reload before saving.',
      ),
    );
    await expect(
      tool('write_script').run(ctx, {
        projectId,
        script: scriptId,
        revision: 3,
        source: 'export function a() {}',
      }),
    ).rejects.toThrow(/đọc lại bằng read_script/);
  });

  it('edit_script replaces unique substrings safely and rejects mismatched revision or non-unique oldText', async () => {
    const { tool, projectCode } = setup();

    // Revision mismatch
    await expect(
      tool('edit_script').run(ctx, {
        projectId,
        script: 'pumps/start.js',
        revision: 1,
        edits: [{ oldText: 'const x = 1;', newText: 'const x = 2;' }],
      }),
    ).rejects.toThrow(/đọc lại bằng read_script/);

    // Non-unique oldText (`ctx.log(` appears twice)
    await expect(
      tool('edit_script').run(ctx, {
        projectId,
        script: 'pumps/start.js',
        revision: 3,
        edits: [{ oldText: 'ctx.log(', newText: 'console.log(' }],
      }),
    ).rejects.toThrow(/xuất hiện 2 lần.*đúng 1 lần/);

    // Missing oldText
    await expect(
      tool('edit_script').run(ctx, {
        projectId,
        script: 'pumps/start.js',
        revision: 3,
        edits: [{ oldText: 'doesNotExist()', newText: 'ok()' }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    // Valid unique edit (including `$&` in newText to ensure literal replacement)
    const edited = await tool('edit_script').run(ctx, {
      projectId,
      script: 'pumps/start.js',
      revision: 3,
      edits: [
        { oldText: 'const x = 1;', newText: 'const x = "$&";' },
        { oldText: 'ctx.log("stop");', newText: 'ctx.log("stopped");' },
      ],
    });
    expect(edited).toMatchObject({
      id: scriptId,
      revision: 4,
      editsApplied: 2,
      functions: ['startPump', 'stopPump'],
    });
    const savedSource = projectCode.update.mock.calls[0][2].source as string;
    expect(savedSource).toContain('const x = "$&";');
    expect(savedSource).toContain('ctx.log("stopped");');
  });

  it('delete_script refuses by default and explains force in Vietnamese', async () => {
    const { tool, projectCode, asset } = setup();
    projectCode.remove.mockRejectedValueOnce(
      new ConflictException({
        message: 'This code is used by widgets.',
        code: 'SCRIPT_IN_USE',
        usages: asset.usages,
        importedBy: ['other.js'],
      }),
    );
    await expect(
      tool('delete_script').run(ctx, { projectId, script: 'pumps/start.js' }),
    ).rejects.toThrow(/force: true[\s\S]*BtnStart/);
    await expect(
      tool('delete_script').run(ctx, { projectId, script: 'pumps/start.js' }),
    ).resolves.toMatchObject({ deleted: true });
    expect(projectCode.remove).toHaveBeenNthCalledWith(
      1,
      projectId,
      scriptId,
      false,
    );
  });

  it('delete_script passes force through', async () => {
    const { tool, projectCode } = setup();
    await tool('delete_script').run(ctx, {
      projectId,
      script: 'pumps/start.js',
      force: true,
    });
    expect(projectCode.remove).toHaveBeenCalledWith(projectId, scriptId, true);
  });

  it('manages startup script (get, set by name, clear with null, run) and returns guide', async () => {
    const { tool, projectStartup } = setup();
    expect(await tool('get_startup_script').run(ctx, { projectId })).toEqual({
      scriptId,
      scriptName: 'pumps/start.js',
      function: 'startPump',
      run: null,
    });

    await tool('set_startup_script').run(ctx, {
      projectId,
      script: 'pumps/start',
      function: 'startPump',
    });
    expect(projectStartup.update).toHaveBeenCalledWith(projectId, {
      scriptId,
      function: 'startPump',
    });

    await tool('set_startup_script').run(ctx, { projectId, script: null });
    expect(projectStartup.update).toHaveBeenCalledWith(projectId, {
      scriptId: null,
      function: null,
    });

    await tool('run_startup_script').run(ctx, { projectId });
    expect(projectStartup.runNow).toHaveBeenCalledWith(projectId);

    const guide = String(await tool('get_script_guide').run(ctx, {}));
    expect(guide).toContain('ctx.readTag');
    expect(guide).toContain('ctx.api');
    expect(guide).toContain('ctx.onTagChange');
    expect(guide).toContain('{t.');
  });
});
