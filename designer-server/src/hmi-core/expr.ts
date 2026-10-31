/**
 * Restricted expression language for templates and bindings.
 *
 * Grammar (Pratt parser): literals, identifiers, member access (`a.b`,
 * `a['b']`, `a[0]`), calls of allow-listed functions only (`round(x, 1)`),
 * unary `! - +`, binary `* / % + - < <= > >= == != && || ??` and `?:`.
 * There are no assignments, method calls, `new`, `this` or closures, and the
 * evaluator never calls `eval`/`Function`. Prototype keys are rejected.
 */

import {
  EXPRESSION_FUNCTIONS,
  looseEquals,
  num,
  str,
  truthy,
} from './expr-functions';
import {
  ExprError,
  FORBIDDEN_KEYS,
  Parser,
  tokenize,
  type ExprNode,
} from './expr-parser';
export { ExprError } from './expr-parser';
export type { ExprNode } from './expr-parser';
export { EXPRESSION_FUNCTIONS, truthy } from './expr-functions';

export const MAX_EXPRESSION_LENGTH = 500;
const MAX_STEPS = 2000;
const parseCache = new Map<string, ExprNode>();

/** Parses an expression; throws ExprError for invalid or disallowed syntax. */
export function parseExpression(source: string): ExprNode {
  if (typeof source !== 'string')
    throw new ExprError('Expression must be a string');
  if (source.length > MAX_EXPRESSION_LENGTH)
    throw new ExprError(
      `Expression exceeds ${MAX_EXPRESSION_LENGTH} characters`,
    );
  const cached = parseCache.get(source);
  if (cached) return cached;
  const node = new Parser(tokenize(source)).parse();
  if (parseCache.size > 5000) parseCache.clear();
  parseCache.set(source, node);
  return node;
}

/** Root identifiers an expression reads (e.g. `props`, `value`). */
export function expressionRoots(
  node: ExprNode,
  into: Set<string> = new Set(),
): Set<string> {
  switch (node.t) {
    case 'id':
      into.add(node.name);
      break;
    case 'mem':
      expressionRoots(node.obj, into);
      expressionRoots(node.key, into);
      break;
    case 'call':
      node.args.forEach((arg) => expressionRoots(arg, into));
      break;
    case 'un':
      expressionRoots(node.a, into);
      break;
    case 'bin':
      expressionRoots(node.a, into);
      expressionRoots(node.b, into);
      break;
    case 'cond':
      expressionRoots(node.c, into);
      expressionRoots(node.a, into);
      expressionRoots(node.b, into);
      break;
    default:
      break;
  }
  return into;
}

/** `props.x` member names read by the expression (first level only). */
export function expressionMembers(
  node: ExprNode,
  root: string,
  into: Set<string> = new Set(),
): Set<string> {
  if (
    node.t === 'mem' &&
    node.obj.t === 'id' &&
    node.obj.name === root &&
    node.key.t === 'lit'
  ) {
    into.add(String(node.key.v));
  }
  switch (node.t) {
    case 'mem':
      expressionMembers(node.obj, root, into);
      expressionMembers(node.key, root, into);
      break;
    case 'call':
      node.args.forEach((arg) => expressionMembers(arg, root, into));
      break;
    case 'un':
      expressionMembers(node.a, root, into);
      break;
    case 'bin':
      expressionMembers(node.a, root, into);
      expressionMembers(node.b, root, into);
      break;
    case 'cond':
      expressionMembers(node.c, root, into);
      expressionMembers(node.a, root, into);
      expressionMembers(node.b, root, into);
      break;
    default:
      break;
  }
  return into;
}

export type ExprScope = Record<string, unknown>;

function readMember(object: unknown, key: unknown): unknown {
  if (object === null || object === undefined) return undefined;
  if (typeof key !== 'string' && typeof key !== 'number') return undefined;
  const name = String(key);
  if (FORBIDDEN_KEYS.has(name)) return undefined;
  if (Array.isArray(object)) {
    if (name === 'length') return object.length;
    const index = Number(name);
    return Number.isInteger(index) && index >= 0 && index < object.length
      ? object[index]
      : undefined;
  }
  if (typeof object === 'string')
    return name === 'length' ? object.length : undefined;
  if (typeof object !== 'object') return undefined;
  // Own enumerable data properties only.
  return Object.prototype.hasOwnProperty.call(object, name)
    ? (object as Record<string, unknown>)[name]
    : undefined;
}

/**
 * Evaluates a parsed expression. Never throws for runtime data problems
 * (missing values, wrong types); returns `undefined`/neutral values instead,
 * so missing or bad tag data cannot break rendering.
 */
export function evaluate(node: ExprNode, scope: ExprScope): unknown {
  let steps = 0;
  const visit = (current: ExprNode): unknown => {
    steps += 1;
    if (steps > MAX_STEPS)
      throw new ExprError('Expression evaluation limit exceeded');
    switch (current.t) {
      case 'lit':
        return current.v;
      case 'id':
        return Object.prototype.hasOwnProperty.call(scope, current.name)
          ? scope[current.name]
          : undefined;
      case 'mem':
        return readMember(visit(current.obj), visit(current.key));
      case 'call': {
        const fn = EXPRESSION_FUNCTIONS[current.fn];
        if (current.fn === 'if') {
          // Short-circuit like a ternary.
          return truthy(visit(current.args[0]))
            ? visit(current.args[1])
            : visit(current.args[2]);
        }
        return fn(...current.args.map(visit));
      }
      case 'un': {
        const value = visit(current.a);
        if (current.op === '!') return !truthy(value);
        if (current.op === '-') return -num(value);
        return num(value);
      }
      case 'bin': {
        if (current.op === '&&') {
          const a = visit(current.a);
          return truthy(a) ? visit(current.b) : a;
        }
        if (current.op === '||') {
          const a = visit(current.a);
          return truthy(a) ? a : visit(current.b);
        }
        if (current.op === '??') {
          const a = visit(current.a);
          return a === null || a === undefined ? visit(current.b) : a;
        }
        const a = visit(current.a);
        const b = visit(current.b);
        switch (current.op) {
          case '+':
            return typeof a === 'string' || typeof b === 'string'
              ? `${str(a)}${str(b)}`
              : num(a) + num(b);
          case '-':
            return num(a) - num(b);
          case '*':
            return num(a) * num(b);
          case '/':
            return num(b) === 0 ? 0 : num(a) / num(b);
          case '%':
            return num(b) === 0 ? 0 : num(a) % num(b);
          case '==':
            return looseEquals(a, b);
          case '!=':
            return !looseEquals(a, b);
          case '<':
            return compare(a, b) < 0;
          case '<=':
            return compare(a, b) <= 0;
          case '>':
            return compare(a, b) > 0;
          case '>=':
            return compare(a, b) >= 0;
          default:
            return undefined;
        }
      }
      case 'cond':
        return truthy(visit(current.c)) ? visit(current.a) : visit(current.b);
      default:
        return undefined;
    }
  };
  return visit(node);
}

function compare(a: unknown, b: unknown): number {
  if (typeof a === 'string' && typeof b === 'string')
    return a < b ? -1 : a > b ? 1 : 0;
  return num(a) - num(b);
}

/** Parses and evaluates; returns `fallback` when the expression is invalid. */
export function evaluateSource(
  source: string,
  scope: ExprScope,
  fallback: unknown = undefined,
): unknown {
  try {
    return evaluate(parseExpression(source), scope);
  } catch {
    return fallback;
  }
}

/** Validates syntax and allowed roots. Returns an error message or null. */
export function checkExpression(
  source: string,
  allowedRoots: readonly string[],
): string | null {
  try {
    const node = parseExpression(source);
    for (const root of expressionRoots(node)) {
      if (!allowedRoots.includes(root)) return `Unknown variable "${root}"`;
    }
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : 'Invalid expression';
  }
}
