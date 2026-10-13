/**
 * Static analysis of a project script (ES module): which functions it exports
 * and which modules it imports. Uses a real JS parser (acorn) instead of regex
 * so every export form is recognised the same way the browser will load it.
 *
 * Kept in sync with designer-web/src/features/project-code/utils/script-exports.ts;
 * both are tested against the shared fixture `script-exports.fixtures.json`.
 */
import { parse } from 'acorn';
import type {
  AnonymousFunctionDeclaration,
  ArrowFunctionExpression,
  Expression,
  FunctionDeclaration,
  FunctionExpression,
  ModuleDeclaration,
  Pattern,
  Program,
  Statement,
} from 'acorn';

export interface ScriptExportedFunction {
  /** Exported name (the name an action references). */
  name: string;
  /** Parameter names; rest parameters are prefixed with `...`, destructured ones keep their source text. */
  params: string[];
  async: boolean;
}

export interface ScriptSyntaxError {
  message: string;
  /** 1-based line. */
  line: number;
  /** 1-based column. */
  column: number;
}

export interface ScriptExports {
  functions: ScriptExportedFunction[];
  /** Module specifiers of static `import` / `export ... from`, in source order, de-duplicated. */
  imports: string[];
  syntaxError?: ScriptSyntaxError;
}

type FunctionLike =
  | FunctionDeclaration
  | AnonymousFunctionDeclaration
  | FunctionExpression
  | ArrowFunctionExpression;

function isFunctionExpression(
  node: Expression | null | undefined,
): node is FunctionExpression | ArrowFunctionExpression {
  return (
    !!node &&
    (node.type === 'FunctionExpression' ||
      node.type === 'ArrowFunctionExpression')
  );
}

function paramName(param: Pattern, source: string): string {
  if (param.type === 'Identifier') return param.name;
  if (param.type === 'AssignmentPattern') return paramName(param.left, source);
  if (param.type === 'RestElement')
    return `...${paramName(param.argument, source)}`;
  return source.slice(param.start, param.end);
}

function describe(
  name: string,
  fn: FunctionLike,
  source: string,
): ScriptExportedFunction {
  return {
    name,
    params: fn.params.map((param) => paramName(param, source)),
    async: fn.async,
  };
}

/** Top-level `function f() {}` and `const f = () => {}` / `const f = function () {}`. */
function collectLocalFunctions(
  body: Array<Statement | ModuleDeclaration>,
): Map<string, FunctionLike> {
  const locals = new Map<string, FunctionLike>();
  for (const statement of body) {
    const declaration =
      statement.type === 'ExportNamedDeclaration' && statement.declaration
        ? statement.declaration
        : statement;
    if (declaration.type === 'FunctionDeclaration' && declaration.id) {
      locals.set(declaration.id.name, declaration);
    } else if (declaration.type === 'VariableDeclaration') {
      for (const declarator of declaration.declarations) {
        if (
          declarator.id.type === 'Identifier' &&
          isFunctionExpression(declarator.init)
        ) {
          locals.set(declarator.id.name, declarator.init);
        }
      }
    }
  }
  return locals;
}

function syntaxErrorOf(error: unknown): ScriptSyntaxError {
  const loc = (error as { loc?: { line: number; column: number } }).loc;
  const raw = error instanceof Error ? error.message : String(error);
  return {
    // acorn appends " (line:column)"; the location is reported separately.
    message: raw.replace(/\s*\(\d+:\d+\)$/, ''),
    line: loc?.line ?? 1,
    column: (loc?.column ?? 0) + 1,
  };
}

export function parseScriptExports(source: string): ScriptExports {
  let program: Program;
  try {
    program = parse(source, {
      ecmaVersion: 'latest',
      sourceType: 'module',
      locations: true,
    });
  } catch (error) {
    return { functions: [], imports: [], syntaxError: syntaxErrorOf(error) };
  }

  const locals = collectLocalFunctions(program.body);
  const functions = new Map<string, ScriptExportedFunction>();
  const imports = new Set<string>();

  for (const statement of program.body) {
    if (
      statement.type === 'ImportDeclaration' ||
      statement.type === 'ExportAllDeclaration'
    ) {
      imports.add(String(statement.source.value));
      continue;
    }
    if (statement.type !== 'ExportNamedDeclaration') continue;

    if (statement.source) {
      // `export { x } from './b.js'`: the target file is analysed on its own (S2-04).
      imports.add(String(statement.source.value));
      continue;
    }

    const declaration = statement.declaration;
    if (declaration?.type === 'FunctionDeclaration') {
      functions.set(
        declaration.id.name,
        describe(declaration.id.name, declaration, source),
      );
    } else if (declaration?.type === 'VariableDeclaration') {
      for (const declarator of declaration.declarations) {
        if (
          declarator.id.type === 'Identifier' &&
          isFunctionExpression(declarator.init)
        ) {
          functions.set(
            declarator.id.name,
            describe(declarator.id.name, declarator.init, source),
          );
        }
      }
    }

    for (const specifier of statement.specifiers) {
      if (specifier.local.type !== 'Identifier') continue;
      const local = locals.get(specifier.local.name);
      if (!local) continue;
      const exported =
        specifier.exported.type === 'Identifier'
          ? specifier.exported.name
          : String(specifier.exported.value);
      functions.set(exported, describe(exported, local, source));
    }
  }

  return { functions: [...functions.values()], imports: [...imports] };
}

/** Exported function names of a script; empty when the script does not parse. */
export function scriptFunctionNames(source: string): string[] {
  return parseScriptExports(source).functions.map((fn) => fn.name);
}
