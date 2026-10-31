/** Strict XML-like markup parser and `{{ }}` splitter of the template syntax (template.ts). */
import { VOID_ELEMENTS } from './template-allowlists';

export interface RawElement {
  tag: string;
  attrs: Array<{ name: string; value: string | null }>;
  children: Array<RawElement | string>;
  line: number;
}
class TemplateSyntaxError extends Error {}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
};
function decodeEntities(text: string): string {
  return text.replace(
    /&(#x[0-9a-fA-F]{1,6}|#[0-9]{1,7}|[a-zA-Z]{2,8});/g,
    (match, body: string) => {
      if (body.startsWith('#x'))
        return safeCodePoint(parseInt(body.slice(2), 16));
      if (body.startsWith('#'))
        return safeCodePoint(parseInt(body.slice(1), 10));
      const value = ENTITIES[body];
      if (value === undefined)
        throw new TemplateSyntaxError(`Unknown entity ${match}`);
      return value;
    },
  );
}
function safeCodePoint(code: number): string {
  if (
    !Number.isFinite(code) ||
    code <= 0 ||
    code > 0x10ffff ||
    (code >= 0xd800 && code <= 0xdfff)
  )
    return '\ufffd';
  return String.fromCodePoint(code);
}
/** Strict markup parser: quoted attributes, explicit closing (except void elements). */
export function parseMarkup(source: string): Array<RawElement | string> {
  const root: RawElement = { tag: '#root', attrs: [], children: [], line: 1 };
  const stack: RawElement[] = [root];
  let i = 0;
  const lineAt = (index: number) => source.slice(0, index).split('\n').length;
  while (i < source.length) {
    const lt = source.indexOf('<', i);
    const textEnd = lt === -1 ? source.length : lt;
    if (textEnd > i) {
      const text = source.slice(i, textEnd);
      if (text.trim() !== '')
        stack[stack.length - 1].children.push(decodeEntities(text));
      else if (text.length > 0 && stack.length > 1)
        stack[stack.length - 1].children.push(' ');
      i = textEnd;
      continue;
    }
    if (source.startsWith('<!--', i)) {
      const end = source.indexOf('-->', i + 4);
      if (end === -1)
        throw new TemplateSyntaxError(
          `Unterminated comment (line ${lineAt(i)})`,
        );
      i = end + 3;
      continue;
    }
    if (source[i + 1] === '!' || source[i + 1] === '?')
      throw new TemplateSyntaxError(
        `Declarations, CDATA and processing instructions are not allowed (line ${lineAt(i)})`,
      );
    if (source[i + 1] === '/') {
      const match = /^<\/([a-zA-Z][a-zA-Z0-9-]*)\s*>/.exec(source.slice(i));
      if (!match)
        throw new TemplateSyntaxError(
          `Malformed closing tag (line ${lineAt(i)})`,
        );
      const current = stack.pop();
      if (!current || current.tag !== match[1] || stack.length === 0)
        throw new TemplateSyntaxError(
          `Unexpected </${match[1]}> (line ${lineAt(i)})`,
        );
      i += match[0].length;
      continue;
    }
    const open = /^<([a-zA-Z][a-zA-Z0-9-]*)/.exec(source.slice(i));
    if (!open)
      throw new TemplateSyntaxError(
        `Unexpected "<" (line ${lineAt(i)}); write &lt; in text`,
      );
    const element: RawElement = {
      tag: open[1],
      attrs: [],
      children: [],
      line: lineAt(i),
    };
    i += open[0].length;
    let selfClosing = false;
    for (;;) {
      const ws = /^\s*/.exec(source.slice(i));
      i += ws ? ws[0].length : 0;
      if (source.startsWith('/>', i)) {
        selfClosing = true;
        i += 2;
        break;
      }
      if (source[i] === '>') {
        i += 1;
        break;
      }
      const attr =
        /^([a-zA-Z_:][-a-zA-Z0-9_:.]*)(\s*=\s*("([^"]*)"|'([^']*)'))?/.exec(
          source.slice(i),
        );
      if (!attr)
        throw new TemplateSyntaxError(
          `Malformed attribute in <${element.tag}> (line ${element.line}); values must be quoted`,
        );
      const value = attr[2] === undefined ? null : (attr[4] ?? attr[5] ?? '');
      if (value !== null && value.includes('<'))
        throw new TemplateSyntaxError(
          `"<" in attribute value (line ${element.line})`,
        );
      if (element.attrs.some((existing) => existing.name === attr[1]))
        throw new TemplateSyntaxError(
          `Duplicate attribute ${attr[1]} (line ${element.line})`,
        );
      element.attrs.push({
        name: attr[1],
        value: value === null ? null : decodeEntities(value),
      });
      i += attr[0].length;
      if (i >= source.length)
        throw new TemplateSyntaxError(`Unterminated <${element.tag}>`);
    }
    stack[stack.length - 1].children.push(element);
    if (!selfClosing && !VOID_ELEMENTS.has(element.tag)) stack.push(element);
  }
  if (stack.length > 1)
    throw new TemplateSyntaxError(
      `<${stack[stack.length - 1].tag}> is not closed (line ${stack[stack.length - 1].line})`,
    );
  return root.children;
}
export function splitInterpolation(
  text: string,
): Array<string | { source: string }> {
  const parts: Array<string | { source: string }> = [];
  let i = 0;
  while (i < text.length) {
    const start = text.indexOf('{{', i);
    if (start === -1) {
      parts.push(text.slice(i));
      break;
    }
    if (start > i) parts.push(text.slice(i, start));
    const end = text.indexOf('}}', start + 2);
    if (end === -1)
      throw new TemplateSyntaxError('Unterminated {{ interpolation');
    parts.push({ source: text.slice(start + 2, end).trim() });
    i = end + 2;
  }
  return parts;
}
