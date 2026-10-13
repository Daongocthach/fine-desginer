import {
  findImportCycle,
  resolveScriptImport,
  scriptImportGraph,
  scriptLoadOrder,
} from './script-imports';

describe('resolveScriptImport', () => {
  it.each([
    ['pumps/start.js', './valve.js', 'pumps/valve.js'],
    ['pumps/start.js', '../utils/fmt.js', 'utils/fmt.js'],
    ['start.js', './utils.js', 'utils.js'],
    ['a/b/c.js', '/utils.js', 'utils.js'],
  ])('%s imports %s → %s', (from, specifier, name) => {
    expect(resolveScriptImport(from, specifier)).toEqual({
      kind: 'local',
      specifier,
      name,
    });
  });

  it('keeps external URLs and rejects bare names or paths above the root', () => {
    expect(resolveScriptImport('a.js', 'https://cdn.example/x.js').kind).toBe(
      'external',
    );
    expect(resolveScriptImport('a.js', 'lodash').kind).toBe('invalid');
    expect(resolveScriptImport('a.js', '../x.js').kind).toBe('invalid');
  });
});

describe('import graph', () => {
  const a = {
    id: 'a',
    name: 'a.js',
    source:
      "import { b } from './lib/b.js'\nexport function main() { return b() }",
  };
  const b = {
    id: 'b',
    name: 'lib/b.js',
    source: "import { c } from './c'\nexport const b = () => c()",
  };
  const c = { id: 'c', name: 'lib/c.js', source: 'export const c = () => 1' };

  it('orders dependencies first, each once', () => {
    const { edges, problems } = scriptImportGraph([a, b, c]);
    expect(problems).toEqual([]);
    expect(scriptLoadOrder(edges, ['a', 'b'])).toEqual(['c', 'b', 'a']);
  });

  it('reports missing scripts and cycles', () => {
    const cyclic = {
      ...c,
      source: "import { main } from '../a.js'\nexport const c = () => main",
    };
    const { edges } = scriptImportGraph([a, b, cyclic]);
    expect(findImportCycle(edges, ['a'])).toEqual(['a', 'b', 'c', 'a']);
    expect(() => scriptLoadOrder(edges, ['a'])).toThrow('Import cycle');
    expect(scriptImportGraph([a]).problems[0]).toMatchObject({
      code: 'SCRIPT_IMPORT_NOT_FOUND',
      scriptName: 'a.js',
    });
  });
});
