import { PrismaService } from '../../database/prisma.service';
import { TagValuesService } from '../datasources/tag-values.service';
import { TagWriteService } from '../datasources/tag-write.service';
import { StartupScriptsService } from './startup-scripts.service';

const PROJECT = 'a0000000-0000-4000-8000-000000000001';
const TAG = 'e0000000-0000-4000-8000-000000000001';

describe('StartupScriptsService', () => {
  const prisma = {
    project: { findUnique: jest.fn(), findMany: jest.fn() },
    projectCodeAsset: { findMany: jest.fn() },
  };
  const values = { read: jest.fn() };
  const writer = {
    write: jest.fn(),
    writeVariable: jest.fn(),
    variableId: jest.fn(),
    assertServerTag: jest.fn(),
  };
  const service = new StartupScriptsService(
    prisma as unknown as PrismaService,
    values as unknown as TagValuesService,
    writer as unknown as TagWriteService,
  );
  const project = (overrides: Record<string, unknown> = {}) => ({
    id: PROJECT,
    name: 'Plant',
    status: 'RUNNING',
    startupScriptId: 's1',
    startupFunction: 'onStart',
    ...overrides,
  });
  const script = (source: string) => [{ id: 's1', name: 'start.js', source }];

  beforeEach(() => {
    jest.resetAllMocks();
    values.read.mockResolvedValue({ values: { [TAG]: { value: 7 } } });
    writer.write.mockResolvedValue({});
  });

  it('runs the startup function once with server-side reads and writes', async () => {
    prisma.project.findUnique.mockResolvedValue(project());
    prisma.projectCodeAsset.findMany.mockResolvedValue(
      script(`export async function onStart(ctx) {
  const value = await ctx.readTag('${TAG}');
  await ctx.writeTag('${TAG}', value + 1);
  ctx.log('done', value);
}`),
    );
    const run = await service.run(PROJECT);
    expect(run).toMatchObject({
      status: 'DONE',
      scriptName: 'start.js',
      function: 'onStart',
      error: null,
    });
    expect(run?.logs.map((entry) => entry.message)).toEqual(['done 7']);
    expect(values.read).toHaveBeenCalledWith(PROJECT, {
      tagIds: [TAG],
      mode: 'live',
      consumer: 'runtime',
    });
    // Startup writes skip the "published screens write this tag" rule.
    expect(writer.write).toHaveBeenCalledWith(
      PROJECT,
      { tagId: TAG, value: 8, consumer: 'runtime' },
      undefined,
      { source: 'startup-script' },
    );
    expect(service.lastRun(PROJECT)).toBe(run);
  });

  it('records failures and rejects tag ids that are not ids', async () => {
    prisma.project.findUnique.mockResolvedValue(project());
    prisma.projectCodeAsset.findMany.mockResolvedValue(
      script(
        `export async function onStart(ctx) { await ctx.writeTag('Pump', 1) }`,
      ),
    );
    const run = await service.run(PROJECT);
    expect(run?.status).toBe('FAILED');
    expect(run?.error).toContain('is not a tag id');
    expect(writer.write).not.toHaveBeenCalled();
  });

  it('does nothing for a stopped project or one without a startup function', async () => {
    prisma.project.findUnique.mockResolvedValue(project({ status: 'STOPPED' }));
    expect(await service.run(PROJECT)).toBeNull();
    prisma.project.findUnique.mockResolvedValue(
      project({ startupScriptId: null, startupFunction: null }),
    );
    expect(await service.run(PROJECT)).toBeNull();
    expect(prisma.projectCodeAsset.findMany).not.toHaveBeenCalled();
  });

  it('stops a run in progress when the project stops', async () => {
    prisma.project.findUnique.mockResolvedValue(project());
    prisma.projectCodeAsset.findMany.mockResolvedValue(
      script(
        `export async function onStart(ctx) { await ctx.readTag('${TAG}') }`,
      ),
    );
    values.read.mockReturnValue(new Promise(() => undefined));
    const running = service.run(PROJECT);
    await new Promise((resolve) => setTimeout(resolve, 50));
    service.statusChanged(PROJECT, 'STOPPED');
    expect((await running)?.status).toBe('STOPPED');
  });
});
