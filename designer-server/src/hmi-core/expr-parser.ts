/** Tokenizer and Pratt parser of the expression language (expr.ts). */
import { EXPRESSION_FUNCTIONS } from './expr-functions';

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

const MAX_DEPTH = 24;
export const FORBIDDEN_KEYS = new Set([
  '__proto__',
  'prototype',
  'constructor',
  '__defineGetter__',
  '__lookupGetter__',
]);
export type Token =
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
export function tokenize(source: string): Token[] {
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
export class Parser {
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
