import variant from '@jitl/quickjs-wasmfile-release-sync';
import {
  newQuickJSWASMModuleFromVariant,
  type QuickJSHandle,
  type VmCallResult,
} from 'quickjs-emscripten-core';
import { findScriptByName, resolveScriptImport } from '../../hmi-core';

/**
 * Runs the startup function of a project in QuickJS (WebAssembly): the
 * script sees only the `ctx` it is given, never Node, the file system or the
 * network. Scripts import each other by relative path, as in the browser;
 * external URLs are not available on the server.
 */

export interface StartupScriptSource {
  id: string;
  name: string;
  source: string;
}

export type StartupLogLevel = 'log' | 'info' | 'warn' | 'error';

/** What a startup script may do; every call is checked by the server services behind it. */
export interface StartupScriptHost {
  readTag(tagId: string): Promise<unknown>;
  writeTag(tagId: string, value: unknown): Promise<void>;
  getVar(name: string): Promise<unknown>;
  setVar(name: string, value: unknown): Promise<void>;
  log(level: StartupLogLevel, message: string): void;
}

export interface StartupScriptLimits {
  /** Whole run, awaited host calls included. */
  timeoutMs: number;
  /** Longest stretch of script code without awaiting the server. */
  sliceMs: number;
  memoryBytes: number;
  stackBytes: number;
  /** ctx calls (readTag, writeTag, getVar, setVar) per run. */
  maxCalls: number;
}

export const STARTUP_SCRIPT_LIMITS: StartupScriptLimits = {
  timeoutMs: 60_000,
  sliceMs: 1_000,
  memoryBytes: 64 * 1024 * 1024,
  stackBytes: 512 * 1024,
  maxCalls: 10_000,
};

export interface StartupScriptRun {
  scripts: readonly StartupScriptSource[];
  entryId: string;
  functionName: string;
  project: { id: string; name: string };
  host: StartupScriptHost;
  signal?: AbortSignal;
  limits?: Partial<StartupScriptLimits>;
}

/** Failure of the script itself (syntax, thrown error, limit), shown to the designer as is. */
export class StartupScriptError extends Error {}

/** Module name the normalizer gives an import it rejects; the loader reports the reason. */
const INVALID_IMPORT = 'fine-invalid-import:';

/** Builds `ctx` and `console` inside the sandbox from the host functions. */
const BOOTSTRAP = `(host, project) => {
  const call = (name) => (...args) => host[name](...args);
  const log = (level) => (...args) => host.log(level, ...args);
  globalThis.console = Object.freeze({ log: log('log'), info: log('info'), warn: log('warn'), error: log('error') });
  return Object.freeze({
    event: Object.freeze({ type: 'PROJECT_START' }),
    project: Object.freeze(project),
    readTag: (tagId) => call('readTag')(String(tagId)),
    writeTag: (tagId, value) => call('writeTag')(String(tagId), value),
    getVar: (name) => call('getVar')(String(name)),
    setVar: (name, value) => call('setVar')(String(name), value),
    log: log('log'),
  });
}`;

/** Text of one log argument: strings as they are, other values as JSON. */
export function formatLogArg(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value === undefined) return 'undefined';
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

function guestErrorMessage(value: unknown): string {
  if (value && typeof value === 'object' && 'message' in value) {
    const { name, message, stack } = value as Record<string, unknown>;
    const where =
      typeof stack === 'string' ? stack.trim().split('\n')[0]?.trim() : '';
    const text = `${typeof name === 'string' && name ? `${name}: ` : ''}${String(message)}`;
    return where ? `${text} (${where})` : text;
  }
  return formatLogArg(value);
}

function hostErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Runs `functionName` exported by the entry script with a fresh `ctx`.
 * Resolves when the function (and its awaited work) finishes; rejects with a
 * StartupScriptError on a script error, a limit, or when `signal` aborts.
 */
export async function runStartupScript(run: StartupScriptRun): Promise<void> {
  const limits = { ...STARTUP_SCRIPT_LIMITS, ...run.limits };
  const entry = run.scripts.find((script) => script.id === run.entryId);
  if (!entry) throw new StartupScriptError('The startup script was deleted');
  if (run.signal?.aborted) throw new StartupScriptError('Stopped');

  // A WebAssembly instance per run, dropped with it: a run that ends badly
  // (stopped while awaiting the server, out of memory) cannot affect the next.
  const quickjs = await newQuickJSWASMModuleFromVariant(variant);
  if (run.signal?.aborted) throw new StartupScriptError('Stopped');
  const runtime = quickjs.newRuntime();
  runtime.setMemoryLimit(limits.memoryBytes);
  runtime.setMaxStackSize(limits.stackBytes);
  let stopReason: string | null = null;
  let sliceDeadline = 0;
  runtime.setInterruptHandler(
    () => stopReason !== null || Date.now() > sliceDeadline,
  );
  const enter = <T>(work: () => T): T => {
    sliceDeadline = Date.now() + limits.sliceMs;
    return work();
  };
  runtime.setModuleLoader(
    (name) => {
      if (name.startsWith(INVALID_IMPORT))
        return { error: new Error(name.slice(INVALID_IMPORT.length)) };
      const script = run.scripts.find((item) => item.name === name);
      return script
        ? script.source
        : { error: new Error(`Script "${name}" does not exist`) };
    },
    (base, specifier) => {
      const resolved = resolveScriptImport(base, specifier);
      const problem =
        resolved.kind === 'external'
          ? 'external URLs are not available in the startup script'
          : resolved.kind === 'invalid'
            ? resolved.reason
            : null;
      if (problem)
        return `${INVALID_IMPORT}${base}: import "${specifier}": ${problem}`;
      const target =
        resolved.kind === 'local'
          ? findScriptByName(run.scripts, resolved.name)
          : undefined;
      return (
        target?.name ??
        `${INVALID_IMPORT}${base}: imported script "${specifier}" does not exist`
      );
    },
  );
  const vm = runtime.newContext();
  let calls = 0;

  const drain = () => {
    if (stopReason !== null || !vm.alive) return;
    const result = enter(() => runtime.executePendingJobs());
    if (result.error) result.error.dispose();
  };
  const take = (result: VmCallResult<QuickJSHandle>): QuickJSHandle => {
    if (result.error) {
      const value: unknown = vm.dump(result.error);
      result.error.dispose();
      throw new StartupScriptError(stopReason ?? guestErrorMessage(value));
    }
    return result.value;
  };
  /** Value of a handle once it settles (handles that are not promises settle at once). */
  const settle = async (handle: QuickJSHandle): Promise<QuickJSHandle> => {
    const state = vm.getPromiseState(handle);
    if (state.type === 'fulfilled') {
      if (state.notAPromise) return handle;
      return state.value;
    }
    if (state.type === 'rejected') return take({ error: state.error });
    const settled = vm.resolvePromise(handle);
    drain();
    return take(await settled);
  };
  const toGuest = (value: unknown): QuickJSHandle => {
    if (value === undefined) return vm.undefined;
    return take(
      vm.evalCode(`(${JSON.stringify(value) ?? 'null'})`, 'value.js'),
    );
  };
  const hostCall = (
    name: string,
    work: (...args: unknown[]) => Promise<unknown>,
  ) =>
    vm.newFunction(name, (...args) => {
      const values = args.map((arg) => vm.dump(arg) as unknown);
      const deferred = vm.newPromise();

      const pending =
        ++calls > limits.maxCalls
          ? Promise.reject(
              new Error(`More than ${limits.maxCalls} ctx calls in one run`),
            )
          : work(...values);
      pending.then(
        (value) => {
          if (stopReason !== null || !vm.alive) return;
          const handle = toGuest(value);
          deferred.resolve(handle);
          drain();
        },
        (error: unknown) => {
          if (stopReason !== null || !vm.alive) return;
          const handle = vm.newError(hostErrorMessage(error));
          deferred.reject(handle);
          drain();
        },
      );
      return deferred.handle;
    });

  const host = vm.newObject();
  vm.setProp(
    host,
    'log',
    vm.newFunction('log', (level, ...args) => {
      const name = vm.getString(level) as StartupLogLevel;
      run.host.log(
        name,
        args.map((arg) => formatLogArg(vm.dump(arg))).join(' '),
      );
    }),
  );
  vm.setProp(
    host,
    'readTag',
    hostCall('readTag', (tagId) => run.host.readTag(String(tagId))),
  );
  vm.setProp(
    host,
    'writeTag',
    hostCall('writeTag', (tagId, value) =>
      run.host.writeTag(String(tagId), value),
    ),
  );
  vm.setProp(
    host,
    'getVar',
    hostCall('getVar', (name) => run.host.getVar(String(name))),
  );
  vm.setProp(
    host,
    'setVar',
    hostCall('setVar', (name, value) => run.host.setVar(String(name), value)),
  );

  let stop: (reason: string) => void = () => undefined;
  const stopped = new Promise<never>((_, reject) => {
    stop = (reason) => {
      if (stopReason !== null) return;
      stopReason = reason;
      reject(new StartupScriptError(reason));
    };
  });
  const timer = setTimeout(
    () => stop(`Timed out after ${limits.timeoutMs / 1000} s`),
    limits.timeoutMs,
  );
  const onAbort = () => stop('Stopped');
  run.signal?.addEventListener('abort', onAbort);

  const execute = async () => {
    const makeCtx = take(enter(() => vm.evalCode(BOOTSTRAP, 'bootstrap.js')));
    const ctx = take(
      enter(() =>
        vm.callFunction(makeCtx, vm.undefined, host, toGuest(run.project)),
      ),
    );
    const namespace = await settle(
      take(
        enter(() => vm.evalCode(entry.source, entry.name, { type: 'module' })),
      ),
    );
    const fn = vm.getProp(namespace, run.functionName);
    if (vm.typeof(fn) !== 'function')
      throw new StartupScriptError(
        `${entry.name} does not export a function "${run.functionName}"`,
      );
    await settle(take(enter(() => vm.callFunction(fn, vm.undefined, ctx))));
  };

  try {
    await Promise.race([execute(), stopped]);
  } catch (error) {
    if (error instanceof StartupScriptError) throw error;
    // Out of memory and similar failures surface as host errors.
    throw new StartupScriptError(stopReason ?? hostErrorMessage(error));
  } finally {
    // Late server replies are ignored; the instance is garbage collected.
    stopReason ??= 'Finished';
    clearTimeout(timer);
    run.signal?.removeEventListener('abort', onAbort);
  }
}
