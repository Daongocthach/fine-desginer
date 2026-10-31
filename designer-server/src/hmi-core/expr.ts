/**
 * Restricted expression language for templates and bindings.
 *
 * Grammar (Pratt parser): literals, identifiers, member access (`a.b`,
 * `a['b']`, `a[0]`), calls of allow-listed functions only (`round(x, 1)`),
 * unary `! - +`, binary `* / % + - < <= > >= == != && || ??` and `?:`.
 * There are no assignments, method calls, `new`, `this` or closures, and the
 * evaluator never calls `eval`/`Function`. Prototype keys are rejected.
 */

export type ExprNode =
  | { t: 'lit'; v: string | number | boolean | null }
  | { t: 'id'; name: string }
  | { t: 'mem'; obj: ExprNode; key: ExprNode }
  | { t: 'call'; fn: string; args: ExprNode[] }
  | { t: 'un'; op: '!' | '-' | '+'; a: ExprNode }
  | { t: 'bin'; op: string; a: ExprNode; b: ExprNode }
  | { t: 'cond'; c: ExprNode; a: ExprNode; b: ExprNode };

export class ExprError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExprError';
  }
}

export const MAX_EXPRESSION_LENGTH = 500;
const MAX_DEPTH = 24;
const MAX_STEPS = 2000;
const FORBIDDEN_KEYS = new Set([
  '__proto__',
  'prototype',
  'constructor',
  '__defineGetter__',
  '__lookupGetter__',
]);

type Token =
  | { k: 'num'; v: number }
  | { k: 'str'; v: string }
  | { k: 'id'; v: string }
  | { k: 'op'; v: string }
  | { k: 'eof' };

const OPERATORS = [
  '===',
  '!==',
  '==',
  '!=',
  '<=',
  '>=',
  '&&',
  '||',
  '??',
  '<',
  '>',
  '+',
  '-',
  '*',
  '/',
  '%',
  '!',
  '?',
  ':',
  '.',
  ',',
  '(',
  ')',
  '[',
  ']',
];

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      i += 1;
      continue;
    }
    if (
      (ch >= '0' && ch <= '9') ||
      (ch === '.' && source[i + 1] >= '0' && source[i + 1] <= '9')
    ) {
      let j = i;
      while (j < source.length && /[0-9.eE]/.test(source[j])) {
        if (
          (source[j] === 'e' || source[j] === 'E') &&
          (source[j + 1] === '-' || source[j + 1] === '+')
        )
          j += 1;
        j += 1;
      }
      const value = Number(source.slice(i, j));
      if (!Number.isFinite(value))
        throw new ExprError(`Invalid number at ${i}`);
      tokens.push({ k: 'num', v: value });
      i = j;
      continue;
    }
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      let value = '';
      while (j < source.length && source[j] !== ch) {
        if (source[j] === '\\') {
          const next = source[j + 1];
          if (next === 'n') value += '\n';
          else if (next === 't') value += '\t';
          else if (next === ch || next === '\\') value += next;
          else throw new ExprError('Unsupported escape in string');
          j += 2;
          continue;
        }
        value += source[j];
        j += 1;
      }
      if (j >= source.length) throw new ExprError('Unterminated string');
      tokens.push({ k: 'str', v: value });
      i = j + 1;
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < source.length && /[A-Za-z0-9_$]/.test(source[j])) j += 1;
      tokens.push({ k: 'id', v: source.slice(i, j) });
      i = j;
      continue;
    }
    const op = OPERATORS.find((candidate) => source.startsWith(candidate, i));
    if (!op) throw new ExprError(`Unexpected character "${ch}"`);
    tokens.push({ k: 'op', v: op === '===' ? '==' : op === '!==' ? '!=' : op });
    i += op.length;
  }
  tokens.push({ k: 'eof' });
  return tokens;
}

const BINARY_PRECEDENCE: Record<string, number> = {
  '??': 1,
  '||': 2,
  '&&': 3,
  '==': 4,
  '!=': 4,
  '<': 5,
  '<=': 5,
  '>': 5,
  '>=': 5,
  '+': 6,
  '-': 6,
  '*': 7,
  '/': 7,
  '%': 7,
};

/** Allow-listed functions. All are pure and total (never throw on bad input). */
export const EXPRESSION_FUNCTIONS: Record<
  string,
  (...args: unknown[]) => unknown
> = {
  round: (x, d) => {
    const n = num(x);
    const digits = clampInt(d, 0, 10, 0);
    const f = 10 ** digits;
    return Math.round(n * f) / f;
  },
  fixed: (x, d) => {
    const n = Number(x);
    if (!Number.isFinite(n)) return '';
    return n.toFixed(clampInt(d, 0, 10, 0));
  },
  floor: (x) => Math.floor(num(x)),
  ceil: (x) => Math.ceil(num(x)),
  abs: (x) => Math.abs(num(x)),
  min: (...xs) => Math.min(...xs.map(num)),
  max: (...xs) => Math.max(...xs.map(num)),
  clamp: (x, lo, hi) => Math.min(num(hi), Math.max(num(lo), num(x))),
  /** Linear map of x from [inMin,inMax] to [outMin,outMax], clamped. */
  scale: (x, inMin, inMax, outMin, outMax) => {
    const a = num(inMin);
    const b = num(inMax);
    if (a === b) return num(outMin);
    const t = Math.min(1, Math.max(0, (num(x) - a) / (b - a)));
    return num(outMin) + t * (num(outMax) - num(outMin));
  },
  /** Percent (0..100) of x within [lo,hi], clamped. */
  pct: (x, lo, hi) => {
    const a = num(lo);
    const b = num(hi);
    if (a === b) return 0;
    return Math.min(100, Math.max(0, ((num(x) - a) / (b - a)) * 100));
  },
  if: (c, a, b) => (truthy(c) ? a : b),
  concat: (...xs) =>
    xs.map((x) => (x === null || x === undefined ? '' : String(x))).join(''),
  str: (x) =>
    x === null || x === undefined ? '' : typeof x === 'object' ? '' : String(x),
  num: (x) => num(x),
  bool: (x) => truthy(x),
  upper: (x) => str(x).toUpperCase(),
  lower: (x) => str(x).toLowerCase(),
  len: (x) => (typeof x === 'string' || Array.isArray(x) ? x.length : 0),
  /** Number formatted with decimals and an optional unit: format(12.345, 1, 'bar') → "12.3 bar". */
  format: (x, d, unit) => {
    const n = Number(x);
    if (x === null || x === undefined || x === '' || !Number.isFinite(n))
      return '—';
    const text = n.toFixed(clampInt(d, 0, 10, 0));
    return unit === undefined || unit === null || unit === ''
      ? text
      : `${text} ${str(unit)}`;
  },
  /** Picks a value by key from alternating key/value arguments: pick(state, 'run', '#0f0', 'stop', '#999', fallback). */
  pick: (key, ...pairs) => {
    for (let i = 0; i + 1 < pairs.length; i += 2)
      if (looseEquals(key, pairs[i])) return pairs[i + 1];
    return pairs.length % 2 === 1 ? pairs[pairs.length - 1] : null;
  },
  isGood: (q) => q === 'good',
};

function num(x: unknown): number {
  if (typeof x === 'number') return Number.isFinite(x) ? x : 0;
  if (typeof x === 'boolean') return x ? 1 : 0;
  if (typeof x === 'string' && x.trim() !== '') {
    const n = Number(x);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function str(x: unknown): string {
  return x === null || x === undefined || typeof x === 'object'
    ? ''
    : String(x);
}

function clampInt(
  x: unknown,
  lo: number,
  hi: number,
  fallback: number,
): number {
  const n =
    typeof x === 'number' && Number.isFinite(x) ? Math.trunc(x) : fallback;
  return Math.min(hi, Math.max(lo, n));
}

export function truthy(x: unknown): boolean {
  if (Array.isArray(x)) return x.length > 0;
  return Boolean(x);
}

function looseEquals(a: unknown, b: unknown): boolean {
  if (typeof a === 'boolean' && typeof b === 'number') return Number(a) === b;
  if (typeof b === 'boolean' && typeof a === 'number') return a === Number(b);
  if (typeof a === 'string' && typeof b === 'number')
    return a.trim() !== '' && Number(a) === b;
  if (typeof b === 'string' && typeof a === 'number')
    return b.trim() !== '' && Number(b) === a;
  return (
    a === b ||
    (a === null && b === undefined) ||
    (a === undefined && b === null)
  );
}

class Parser {
  private pos = 0;
  constructor(private readonly tokens: Token[]) {}

  parse(): ExprNode {
    const node = this.expression(0, 0);
    if (this.peek().k !== 'eof')
      throw new ExprError('Unexpected token after expression');
    return node;
  }

  private peek(): Token {
    return this.tokens[this.pos];
  }

  private next(): Token {
    return this.tokens[this.pos++];
  }

  private isOp(value: string): boolean {
    const token = this.peek();
    return token.k === 'op' && token.v === value;
  }

  private expect(value: string): void {
    if (!this.isOp(value)) throw new ExprError(`Expected "${value}"`);
    this.pos += 1;
  }

  private expression(minPrecedence: number, depth: number): ExprNode {
    if (depth > MAX_DEPTH)
      throw new ExprError('Expression is nested too deeply');
    let left = this.unary(depth + 1);
    for (;;) {
      const token = this.peek();
      if (token.k !== 'op') break;
      if (token.v === '?' && minPrecedence === 0) {
        this.pos += 1;
        const a = this.expression(0, depth + 1);
        this.expect(':');
        const b = this.expression(0, depth + 1);
        left = { t: 'cond', c: left, a, b };
        continue;
      }
      const precedence = BINARY_PRECEDENCE[token.v];
      if (precedence === undefined || precedence <= minPrecedence) break;
      this.pos += 1;
      const right = this.expression(precedence, depth + 1);
      left = { t: 'bin', op: token.v, a: left, b: right };
    }
    return left;
  }

  private unary(depth: number): ExprNode {
    if (depth > MAX_DEPTH)
      throw new ExprError('Expression is nested too deeply');
    const token = this.peek();
    if (
      token.k === 'op' &&
      (token.v === '!' || token.v === '-' || token.v === '+')
    ) {
      this.pos += 1;
      return { t: 'un', op: token.v, a: this.unary(depth + 1) };
    }
    return this.postfix(this.primary(depth), depth);
  }

  private primary(depth: number): ExprNode {
    const token = this.next();
    if (token.k === 'num') return { t: 'lit', v: token.v };
    if (token.k === 'str') return { t: 'lit', v: token.v };
    if (token.k === 'id') {
      if (token.v === 'true') return { t: 'lit', v: true };
      if (token.v === 'false') return { t: 'lit', v: false };
      if (token.v === 'null' || token.v === 'undefined')
        return { t: 'lit', v: null };
      if (this.isOp('(')) {
        if (
          !Object.prototype.hasOwnProperty.call(EXPRESSION_FUNCTIONS, token.v)
        )
          throw new ExprError(`Unknown function "${token.v}"`);
        this.pos += 1;
        const args: ExprNode[] = [];
        if (!this.isOp(')')) {
          for (;;) {
            args.push(this.expression(0, depth + 1));
            if (this.isOp(',')) {
              this.pos += 1;
              continue;
            }
            break;
          }
        }
        this.expect(')');
        if (args.length > 16) throw new ExprError('Too many arguments');
        return { t: 'call', fn: token.v, args };
      }
      if (FORBIDDEN_KEYS.has(token.v))
        throw new ExprError(`Forbidden identifier "${token.v}"`);
      return { t: 'id', name: token.v };
    }
    if (token.k === 'op' && token.v === '(') {
      const inner = this.expression(0, depth + 1);
      this.expect(')');
      return inner;
    }
    throw new ExprError('Unexpected token');
  }

  private postfix(node: ExprNode, depth: number): ExprNode {
    let current = node;
    for (;;) {
      if (this.isOp('.')) {
        this.pos += 1;
        const name = this.next();
        if (name.k !== 'id') throw new ExprError('Expected property name');
        if (FORBIDDEN_KEYS.has(name.v))
          throw new ExprError(`Forbidden property "${name.v}"`);
        current = { t: 'mem', obj: current, key: { t: 'lit', v: name.v } };
        continue;
      }
      if (this.isOp('[')) {
        this.pos += 1;
        const key = this.expression(0, depth + 1);
        this.expect(']');
        if (
          key.t === 'lit' &&
          typeof key.v === 'string' &&
          FORBIDDEN_KEYS.has(key.v)
        )
          throw new ExprError(`Forbidden property "${key.v}"`);
        current = { t: 'mem', obj: current, key };
        continue;
      }
      if (this.isOp('('))
        throw new ExprError('Only allow-listed functions can be called');
      return current;
    }
  }
}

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
