import {
  runStartupScript,
  StartupScriptError,
  type StartupScriptHost,
  type StartupScriptSource,
} from './startup-script.sandbox';

const TAG = 'e0000000-0000-4000-8000-000000000001';

function host(overrides: Partial<StartupScriptHost> = {}) {
  const logs: string[] = [];
  const writes: Array<[string, unknown]> = [];
  const vars = new Map<string, unknown>([['mode', 'auto']]);
  const value: StartupScriptHost = {
    readTag: (tagId) => Promise.resolve(tagId === TAG ? 21.5 : null),
    writeTag: (tagId, next) => {
      writes.push([tagId, next]);
      return Promise.resolve();
    },
    getVar: (name) => Promise.resolve(vars.get(name) ?? null),
    setVar: (name, next) => {
      vars.set(name, next);
      return Promise.resolve();
    },
    log: (level, message) => logs.push(`${level}:${message}`),
    ...overrides,
  };
  return { value, logs, writes, vars };
}

const run = (
  scripts: StartupScriptSource[],
  fn: string,
  target = host(),
  extra: Partial<Parameters<typeof runStartupScript>[0]> = {},
) =>
  runStartupScript({
    scripts,
    entryId: scripts[0].id,
    functionName: fn,
    project: { id: 'p1', name: 'Plant' },
    host: target.value,
    ...extra,
  });

describe('runStartupScript', () => {
  it('runs the function with ctx, local imports and awaited server calls', async () => {
    const target = host();
    await run(
      [
        {
          id: 'a',
          name: 'start.js',
          source: `import { double } from './lib/math.js';
export async function onStart(ctx) {
  const value = await ctx.readTag('${TAG}');
  await ctx.writeTag('${TAG}', double(value));
  await ctx.setVar('started', ctx.project.name + ':' + ctx.event.type);
  console.warn('mode', await ctx.getVar('mode'), { ok: true });
}`,
        },
        {
          id: 'b',
          name: 'lib/math.js',
          source: 'export const double = (n) => n * 2;',
        },
      ],
      'onStart',
      target,
    );
    expect(target.writes).toEqual([[TAG, 43]]);
    expect(target.vars.get('started')).toBe('Plant:PROJECT_START');
    expect(target.logs).toEqual(['warn:mode auto {"ok":true}']);
  });

  it('turns server errors into script exceptions the script can catch', async () => {
    const target = host({
      writeTag: () => Promise.reject(new Error('Tag is read-only')),
    });
    await run(
      [
        {
          id: 'a',
          name: 'start.js',
          source: `export async function onStart(ctx) {
  try { await ctx.writeTag('x', 1) } catch (error) { ctx.log('caught', error.message) }
}`,
        },
      ],
      'onStart',
      target,
    );
    expect(target.logs).toEqual(['log:caught Tag is read-only']);
  });

  it('reports thrown errors, missing functions and imports', async () => {
    await expect(
      run(
        [
          {
            id: 'a',
            name: 'start.js',
            source: 'export function onStart() { throw new Error("boom") }',
          },
        ],
        'onStart',
      ),
    ).rejects.toThrow('Error: boom');
    await expect(
      run(
        [{ id: 'a', name: 'start.js', source: 'export const x = 1' }],
        'onStart',
      ),
    ).rejects.toThrow('does not export a function "onStart"');
    await expect(
      run(
        [
          {
            id: 'a',
            name: 'start.js',
            source:
              'import "https://example.com/x.js"; export function go() {}',
          },
        ],
        'go',
      ),
    ).rejects.toThrow('external URLs are not available');
  });

  it('has no access to Node', async () => {
    const target = host();
    await run(
      [
        {
          id: 'a',
          name: 'start.js',
          source: `export function onStart(ctx) {
  ctx.log(typeof process, typeof require, typeof fetch, typeof setTimeout);
  ctx.log(typeof ctx.readTag.constructor('return this')().process);
}`,
        },
      ],
      'onStart',
      target,
    );
    expect(target.logs).toEqual([
      'log:undefined undefined undefined undefined',
      'log:undefined',
    ]);
  });

  it('interrupts endless loops and stops on timeout or abort', async () => {
    const loop = [
      {
        id: 'a',
        name: 'start.js',
        source: 'export function onStart() { for (;;) {} }',
      },
    ];
    await expect(
      run(loop, 'onStart', host(), { limits: { sliceMs: 50 } }),
    ).rejects.toThrow(StartupScriptError);

    const waits = [
      {
        id: 'a',
        name: 'start.js',
        source: `export async function onStart(ctx) { await ctx.readTag('${TAG}') }`,
      },
    ];
    const hang = host({ readTag: () => new Promise(() => undefined) });
    await expect(
      run(waits, 'onStart', hang, { limits: { timeoutMs: 50 } }),
    ).rejects.toThrow('Timed out');

    const controller = new AbortController();
    const running = run(waits, 'onStart', hang, { signal: controller.signal });
    setTimeout(() => controller.abort(), 20);
    await expect(running).rejects.toThrow('Stopped');
  });
});
