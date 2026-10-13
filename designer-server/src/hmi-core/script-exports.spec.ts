import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseScriptExports, scriptFunctionNames } from './script-exports';

interface Fixture {
  name: string;
  source: string;
  expected: {
    functions: Array<{ name: string; params: string[]; async: boolean }>;
    imports: string[];
    syntaxError?: { line: number; column: number };
  };
}

const fixtures = JSON.parse(
  readFileSync(join(__dirname, 'script-exports.fixtures.json'), 'utf8'),
) as Fixture[];

describe('parseScriptExports (shared fixture)', () => {
  it.each(fixtures.map((fixture) => [fixture.name, fixture] as const))(
    '%s',
    (_name, fixture) => {
      const result = parseScriptExports(fixture.source);
      expect(result.functions).toEqual(fixture.expected.functions);
      expect(result.imports).toEqual(fixture.expected.imports);
      if (fixture.expected.syntaxError) {
        expect(result.syntaxError).toMatchObject(fixture.expected.syntaxError);
        expect(result.syntaxError?.message).toEqual(expect.any(String));
        expect(result.syntaxError?.message).not.toMatch(/\(\d+:\d+\)$/);
      } else {
        expect(result.syntaxError).toBeUndefined();
      }
    },
  );
});

describe('scriptFunctionNames', () => {
  it('lists names of every export form', () => {
    const source = [
      'export function a() {}',
      'export async function b() {}',
      'export const c = () => {}',
      'function d() {}',
      'export { d as e }',
    ].join('\n');
    expect(scriptFunctionNames(source)).toEqual(['a', 'b', 'c', 'e']);
  });

  it('is empty for an unparsable script', () => {
    expect(scriptFunctionNames('export function (')).toEqual([]);
  });
});
