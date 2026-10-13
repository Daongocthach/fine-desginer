/**
 * Imports between the scripts of a project. A script imports another one by
 * its name, relative to its own (virtual) folder: `pumps/start.js` imports
 * `../utils/fmt.js` or `./valve.js`; `/utils/fmt.js` starts at the root.
 * External URLs (`https:`, `http:`, `data:`) load as before under the CSP.
 *
 * Copied to designer-web/src/features/project-code/utils/script-imports.ts.
 */
import { parseScriptExports } from './script-exports';

export type ScriptImport =
  | { kind: 'local'; specifier: string; name: string }
  | { kind: 'external'; specifier: string }
  | { kind: 'invalid'; specifier: string; reason: string };

const EXTERNAL_RE = /^(?:https?:|data:)/i;

/** Folder part of a script name: `pumps/start.js` → `pumps`. */
export function scriptFolder(name: string): string {
  const index = name.lastIndexOf('/');
  return index < 0 ? '' : name.slice(0, index);
}

/** Resolves an import specifier of the script `fromName` to a script name of the project. */
export function resolveScriptImport(
  fromName: string,
  specifier: string,
): ScriptImport {
  if (EXTERNAL_RE.test(specifier)) return { kind: 'external', specifier };
  let base: string[];
  let path: string;
  if (specifier.startsWith('/')) {
    base = [];
    path = specifier.slice(1);
  } else if (specifier.startsWith('./') || specifier.startsWith('../')) {
    base = scriptFolder(fromName).split('/').filter(Boolean);
    path = specifier;
  } else {
    return {
      kind: 'invalid',
      specifier,
      reason: `Use a relative path to import a project script (for example "./${specifier}")`,
    };
  }
  const parts = [...base];
  for (const segment of path.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      if (!parts.length)
        return {
          kind: 'invalid',
          specifier,
          reason: 'The path goes above the root folder of the project scripts',
        };
      parts.pop();
    } else parts.push(segment);
  }
  if (!parts.length)
    return {
      kind: 'invalid',
      specifier,
      reason: 'The path does not name a script',
    };
  return { kind: 'local', specifier, name: parts.join('/') };
}

/** Finds a script by resolved name; `fmt` also matches `fmt.js`. */
export function findScriptByName<T extends { name: string }>(
  scripts: readonly T[],
  name: string,
): T | undefined {
  return (
    scripts.find((script) => script.name === name) ??
    scripts.find((script) => script.name === `${name}.js`)
  );
}

export interface ScriptSource {
  id: string;
  name: string;
  source: string;
}

export interface ScriptGraphProblem {
  code:
    'SCRIPT_IMPORT_NOT_FOUND' | 'SCRIPT_IMPORT_INVALID' | 'SCRIPT_IMPORT_CYCLE';
  message: string;
  /** Script whose import fails. */
  scriptName: string;
  specifier?: string;
  /** Names of the scripts in the cycle, first one repeated at the end. */
  cycle?: string[];
}

/** Local imports of each script: script id → imported script ids (in source order). */
export function scriptImportGraph(scripts: readonly ScriptSource[]): {
  edges: Map<string, string[]>;
  problems: ScriptGraphProblem[];
} {
  const edges = new Map<string, string[]>();
  const problems: ScriptGraphProblem[] = [];
  for (const script of scripts) {
    const targets: string[] = [];
    for (const specifier of parseScriptExports(script.source).imports) {
      const resolved = resolveScriptImport(script.name, specifier);
      if (resolved.kind === 'external') continue;
      if (resolved.kind === 'invalid') {
        problems.push({
          code: 'SCRIPT_IMPORT_INVALID',
          message: `${script.name}: import "${specifier}": ${resolved.reason}`,
          scriptName: script.name,
          specifier,
        });
        continue;
      }
      const target = findScriptByName(scripts, resolved.name);
      if (!target) {
        problems.push({
          code: 'SCRIPT_IMPORT_NOT_FOUND',
          message: `${script.name}: imported script "${resolved.name}" does not exist`,
          scriptName: script.name,
          specifier,
        });
        continue;
      }
      if (!targets.includes(target.id)) targets.push(target.id);
    }
    edges.set(script.id, targets);
  }
  return { edges, problems };
}

/** First import cycle reachable from `startIds`, as script ids (first repeated at the end). */
export function findImportCycle(
  edges: ReadonlyMap<string, readonly string[]>,
  startIds: readonly string[] = [...edges.keys()],
): string[] | undefined {
  const state = new Map<string, 'visiting' | 'done'>();
  const stack: string[] = [];
  const visit = (id: string): string[] | undefined => {
    if (state.get(id) === 'done') return undefined;
    if (state.get(id) === 'visiting')
      return [...stack.slice(stack.indexOf(id)), id];
    state.set(id, 'visiting');
    stack.push(id);
    for (const next of edges.get(id) ?? []) {
      const cycle = visit(next);
      if (cycle) return cycle;
    }
    stack.pop();
    state.set(id, 'done');
    return undefined;
  };
  for (const id of startIds) {
    const cycle = visit(id);
    if (cycle) return cycle;
  }
  return undefined;
}

/**
 * The scripts `rootIds` need, dependencies first (each once). Throws on a
 * cycle; ignores unknown ids.
 */
export function scriptLoadOrder(
  edges: ReadonlyMap<string, readonly string[]>,
  rootIds: readonly string[],
): string[] {
  const cycle = findImportCycle(edges, rootIds);
  if (cycle) throw new Error(`Import cycle: ${cycle.join(' → ')}`);
  const order: string[] = [];
  const seen = new Set<string>();
  const visit = (id: string) => {
    if (seen.has(id) || !edges.has(id)) return;
    seen.add(id);
    for (const next of edges.get(id) ?? []) visit(next);
    order.push(id);
  };
  rootIds.forEach(visit);
  return order;
}
