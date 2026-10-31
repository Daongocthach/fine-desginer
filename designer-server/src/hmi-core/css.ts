/**
 * Restricted CSS for component definitions.
 *
 * The stylesheet is parsed into rules, every selector, property and value is
 * checked against allow-lists, and the output is scoped: selectors get the
 * definition's scope class as prefix (`:host` becomes the scope class itself)
 * and keyframe names get the scope as prefix. A definition therefore cannot
 * style the editor or other components.
 */
import { checkUrl } from './url-policy';
import type { Issue } from './types';

export const MAX_CSS_LENGTH = 32 * 1024;
export const MAX_CSS_RULES = 500;
const MAX_VALUE_LENGTH = 600;

export const ALLOWED_CSS_PROPERTIES = new Set([
  'align-content',
  'align-items',
  'align-self',
  'animation',
  'animation-delay',
  'animation-direction',
  'animation-duration',
  'animation-fill-mode',
  'animation-iteration-count',
  'animation-name',
  'animation-play-state',
  'animation-timing-function',
  'aspect-ratio',
  'background',
  'background-color',
  'background-image',
  'background-position',
  'background-repeat',
  'background-size',
  'border',
  'border-bottom',
  'border-color',
  'border-left',
  'border-radius',
  'border-right',
  'border-style',
  'border-top',
  'border-width',
  'border-top-left-radius',
  'border-top-right-radius',
  'border-bottom-left-radius',
  'border-bottom-right-radius',
  'bottom',
  'box-shadow',
  'box-sizing',
  'color',
  'column-gap',
  'content',
  'cursor',
  'display',
  'fill',
  'fill-opacity',
  'filter',
  'flex',
  'flex-basis',
  'flex-direction',
  'flex-grow',
  'flex-shrink',
  'flex-wrap',
  'font',
  'font-family',
  'font-size',
  'font-style',
  'font-variant-numeric',
  'font-weight',
  'gap',
  'grid-area',
  'grid-column',
  'grid-row',
  'grid-template-areas',
  'grid-template-columns',
  'grid-template-rows',
  'height',
  'inset',
  'justify-content',
  'justify-items',
  'justify-self',
  'left',
  'letter-spacing',
  'line-height',
  'margin',
  'margin-bottom',
  'margin-left',
  'margin-right',
  'margin-top',
  'max-height',
  'max-width',
  'min-height',
  'min-width',
  'mix-blend-mode',
  'object-fit',
  'object-position',
  'opacity',
  'outline',
  'outline-color',
  'outline-offset',
  'outline-style',
  'outline-width',
  'overflow',
  'overflow-x',
  'overflow-y',
  'padding',
  'padding-bottom',
  'padding-left',
  'padding-right',
  'padding-top',
  'pointer-events',
  'position',
  'right',
  'rotate',
  'row-gap',
  'scale',
  'stop-color',
  'stop-opacity',
  'stroke',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-opacity',
  'stroke-width',
  'text-align',
  'text-anchor',
  'text-decoration',
  'text-overflow',
  'text-shadow',
  'text-transform',
  'top',
  'transform',
  'transform-box',
  'transform-origin',
  'transition',
  'transition-delay',
  'transition-duration',
  'transition-property',
  'transition-timing-function',
  'translate',
  'user-select',
  'vector-effect',
  'vertical-align',
  'visibility',
  'white-space',
  'width',
  'word-break',
  'z-index',
  'dominant-baseline',
  'paint-order',
  'shape-rendering',
]);

const ALLOWED_FUNCTIONS = new Set([
  'var',
  'calc',
  'min',
  'max',
  'clamp',
  'rgb',
  'rgba',
  'hsl',
  'hsla',
  'color-mix',
  'linear-gradient',
  'radial-gradient',
  'conic-gradient',
  'repeating-linear-gradient',
  'repeating-radial-gradient',
  'translate',
  'translatex',
  'translatey',
  'rotate',
  'scale',
  'scalex',
  'scaley',
  'skew',
  'skewx',
  'skewy',
  'matrix',
  'cubic-bezier',
  'steps',
  'drop-shadow',
  'blur',
  'brightness',
  'contrast',
  'grayscale',
  'saturate',
  'opacity',
  'invert',
  'sepia',
  'hue-rotate',
  'url',
  'repeat',
  'minmax',
]);

const ALLOWED_PSEUDO = new Set([
  'hover',
  'active',
  'focus',
  'focus-visible',
  'first-child',
  'last-child',
  'only-child',
  'nth-child',
  'nth-of-type',
  'disabled',
  'checked',
  'empty',
]);

/**
 * Checks one CSS value. Returns an error message or null. Used for the
 * stylesheet, for `fd-style-*` results at render time and for container style.
 */
export function checkCssValue(property: string, value: string): string | null {
  if (value.length > MAX_VALUE_LENGTH) return 'Value is too long';
  if (/[;{}<>\\@]/.test(value)) return 'Value contains a forbidden character';
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(value))
    return 'Value contains control characters';
  const lower = value.toLowerCase();
  if (/expression\s*\(|javascript:|vbscript:|-moz-binding|behavior/.test(lower))
    return 'Value is not allowed';
  if (property === 'position' && /\bfixed\b|\bsticky\b/.test(lower))
    return 'position: fixed/sticky is not allowed';
  if (
    property === 'content' &&
    !/^\s*(none|normal|"[^"]*"|'[^']*')\s*$/.test(value)
  )
    return 'content accepts only a quoted string';
  const functionRe = /([a-zA-Z-]+)\s*\(/g;
  let match: RegExpExecArray | null;
  while ((match = functionRe.exec(value))) {
    const name = match[1].toLowerCase();
    if (!ALLOWED_FUNCTIONS.has(name))
      return `CSS function ${name}() is not allowed`;
  }
  const urlRe = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/gi;
  let urlCount = 0;
  while ((match = urlRe.exec(value))) {
    urlCount += 1;
    const url = match[1] ?? match[2] ?? match[3] ?? '';
    const check = checkUrl(url, ['asset', 'upload', 'data-image']);
    if (!check.ok)
      return url.startsWith('#')
        ? 'url(#id) cannot be used in CSS; use the SVG attribute instead'
        : (check.reason ?? 'URL not allowed');
  }
  if (/url\s*\(/i.test(value) && urlCount === 0) return 'Malformed url()';
  return null;
}

export function isAllowedCssProperty(property: string): boolean {
  return (
    ALLOWED_CSS_PROPERTIES.has(property) ||
    /^--[a-z][a-z0-9-]{0,63}$/.test(property)
  );
}

/** camelCase (React style key) -> kebab-case CSS property. */
export function kebabCase(property: string): string {
  return property.startsWith('--')
    ? property
    : property.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`);
}

export interface CssRule {
  type: 'rule';
  selectors: string[];
  declarations: Array<[string, string]>;
}

export interface CssKeyframes {
  type: 'keyframes';
  name: string;
  frames: Array<{ selector: string; declarations: Array<[string, string]> }>;
}

export type CssStatement = CssRule | CssKeyframes;

export interface ParsedCss {
  statements: CssStatement[];
  issues: Issue[];
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, ' ');
}

function findBlockEnd(source: string, open: number): number {
  let depth = 0;
  let quote: string | null = null;
  for (let i = open; i < source.length; i += 1) {
    const ch = source[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function splitTopLevel(source: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let start = 0;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth -= 1;
    else if (ch === separator && depth === 0) {
      parts.push(source.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(source.slice(start));
  return parts;
}

function parseDeclarations(
  block: string,
  path: string,
  issues: Issue[],
): Array<[string, string]> {
  const declarations: Array<[string, string]> = [];
  for (const part of splitTopLevel(block, ';')) {
    const text = part.trim();
    if (!text) continue;
    const colon = text.indexOf(':');
    if (colon <= 0) {
      issues.push({
        path,
        message: `Invalid declaration "${text.slice(0, 40)}"`,
        severity: 'error',
      });
      continue;
    }
    const property = text.slice(0, colon).trim().toLowerCase();
    let value = text.slice(colon + 1).trim();
    const important = /!important\s*$/i.test(value);
    if (important) value = value.replace(/!important\s*$/i, '').trim();
    if (!isAllowedCssProperty(property)) {
      issues.push({
        path,
        message: `CSS property "${property}" is not allowed`,
        severity: 'error',
      });
      continue;
    }
    const problem = checkCssValue(property, value);
    if (problem) {
      issues.push({
        path,
        message: `${property}: ${problem}`,
        severity: 'error',
      });
      continue;
    }
    declarations.push([property, important ? `${value} !important` : value]);
  }
  return declarations;
}

/** Checks one selector against the allowed grammar. Returns an error message or null. */
export function checkSelector(selector: string): string | null {
  const text = selector.trim();
  if (!text) return 'Empty selector';
  if (text.length > 300) return 'Selector is too long';
  if (text.includes('#'))
    return 'ID selectors are not allowed (template IDs are rewritten per instance); use classes';
  let rest = text;
  if (rest.startsWith(':host')) rest = rest.slice(5);
  else if (rest.includes(':host'))
    return ':host is only allowed at the start of a selector';
  const tokenRe =
    /^(\s*[>+~]\s*|\s+|\*|[a-zA-Z][a-zA-Z0-9-]*|\.[a-zA-Z_-][a-zA-Z0-9_-]*|\[[a-zA-Z_:][a-zA-Z0-9_:.-]*(?:[~|^$*]?=(?:"[^"\\]*"|'[^'\\]*'|[a-zA-Z0-9_-]+))?\]|::?(?:[a-z-]+)(?:\((?:[0-9n+\-\s]+|odd|even)\))?)/;
  while (rest.length > 0) {
    const match = tokenRe.exec(rest);
    if (!match)
      return `Unsupported selector syntax near "${rest.slice(0, 20)}"`;
    const token = match[0];
    if (token.startsWith(':')) {
      const pseudo = token.replace(/^::?/, '').replace(/\(.*$/, '');
      if (token.startsWith('::')) {
        if (pseudo !== 'before' && pseudo !== 'after')
          return `Pseudo-element ::${pseudo} is not allowed`;
      } else if (!ALLOWED_PSEUDO.has(pseudo)) {
        return `Pseudo-class :${pseudo} is not allowed`;
      }
    }
    if (/^(html|body|head|iframe|script|style)$/i.test(token.trim()))
      return `Selector "${token.trim()}" is not allowed`;
    rest = rest.slice(token.length);
  }
  return null;
}

/** Parses and validates a stylesheet. */
export function parseCss(input: string): ParsedCss {
  const issues: Issue[] = [];
  const statements: CssStatement[] = [];
  if (input.length > MAX_CSS_LENGTH) {
    return {
      statements,
      issues: [
        {
          path: 'css',
          message: `CSS exceeds ${MAX_CSS_LENGTH} bytes`,
          severity: 'error',
        },
      ],
    };
  }
  if (input.includes('\\'))
    issues.push({
      path: 'css',
      message: 'Backslash escapes are not allowed in CSS',
      severity: 'error',
    });
  if (input.includes('<'))
    issues.push({
      path: 'css',
      message: 'The character "<" is not allowed in CSS',
      severity: 'error',
    });
  const source = stripComments(input);
  let i = 0;
  let ruleCount = 0;
  while (i < source.length) {
    const open = source.indexOf('{', i);
    const tail = source.slice(i, open === -1 ? undefined : open).trim();
    if (open === -1) {
      if (tail)
        issues.push({
          path: 'css',
          message: `Unexpected text "${tail.slice(0, 40)}"`,
          severity: 'error',
        });
      break;
    }
    const close = findBlockEnd(source, open);
    if (close === -1) {
      issues.push({
        path: 'css',
        message: 'Unbalanced braces',
        severity: 'error',
      });
      break;
    }
    const prelude = tail;
    const block = source.slice(open + 1, close);
    i = close + 1;
    ruleCount += 1;
    if (ruleCount > MAX_CSS_RULES) {
      issues.push({
        path: 'css',
        message: `CSS exceeds ${MAX_CSS_RULES} rules`,
        severity: 'error',
      });
      break;
    }
    const path = `css[${ruleCount}]`;
    if (prelude.startsWith('@')) {
      const keyframes = /^@keyframes\s+([a-zA-Z_][a-zA-Z0-9_-]{0,63})$/.exec(
        prelude,
      );
      if (!keyframes) {
        issues.push({
          path,
          message: `At-rule "${prelude.split(/\s/)[0]}" is not allowed`,
          severity: 'error',
        });
        continue;
      }
      const frames: CssKeyframes['frames'] = [];
      let j = 0;
      while (j < block.length) {
        const frameOpen = block.indexOf('{', j);
        if (frameOpen === -1) {
          if (block.slice(j).trim())
            issues.push({
              path,
              message: 'Invalid keyframes block',
              severity: 'error',
            });
          break;
        }
        const frameClose = block.indexOf('}', frameOpen);
        if (frameClose === -1) {
          issues.push({
            path,
            message: 'Invalid keyframes block',
            severity: 'error',
          });
          break;
        }
        const selector = block.slice(j, frameOpen).trim();
        if (
          !/^(from|to|\d{1,3}(\.\d+)?%)(\s*,\s*(from|to|\d{1,3}(\.\d+)?%))*$/.test(
            selector,
          )
        ) {
          issues.push({
            path,
            message: `Invalid keyframe selector "${selector}"`,
            severity: 'error',
          });
        } else {
          frames.push({
            selector,
            declarations: parseDeclarations(
              block.slice(frameOpen + 1, frameClose),
              path,
              issues,
            ),
          });
        }
        j = frameClose + 1;
      }
      statements.push({ type: 'keyframes', name: keyframes[1], frames });
      continue;
    }
    if (block.includes('{')) {
      issues.push({
        path,
        message: 'Nested rules are not supported',
        severity: 'error',
      });
      continue;
    }
    const selectors = splitTopLevel(prelude, ',').map((selector) =>
      selector.trim(),
    );
    const bad = selectors
      .map(checkSelector)
      .find((problem) => problem !== null);
    if (bad) {
      issues.push({ path, message: bad, severity: 'error' });
      continue;
    }
    statements.push({
      type: 'rule',
      selectors,
      declarations: parseDeclarations(block, path, issues),
    });
  }
  return { statements, issues };
}

/** Renders validated statements as a stylesheet scoped to `scopeClass`. */
export function scopeCss(
  statements: readonly CssStatement[],
  scopeClass: string,
): string {
  const keyframeNames = new Set(
    statements
      .filter((s): s is CssKeyframes => s.type === 'keyframes')
      .map((s) => s.name),
  );
  const renameAnimations = (property: string, value: string) => {
    if (property !== 'animation' && property !== 'animation-name') return value;
    return value.replace(/[a-zA-Z_][a-zA-Z0-9_-]*/g, (word) =>
      keyframeNames.has(word) ? `${scopeClass}-${word}` : word,
    );
  };
  const body = (declarations: Array<[string, string]>) =>
    declarations
      .map(
        ([property, value]) =>
          `${property}:${renameAnimations(property, value)}`,
      )
      .join(';');
  return statements
    .map((statement) => {
      if (statement.type === 'keyframes') {
        const frames = statement.frames
          .map((frame) => `${frame.selector}{${body(frame.declarations)}}`)
          .join('');
        return `@keyframes ${scopeClass}-${statement.name}{${frames}}`;
      }
      const selectors = statement.selectors.map((selector) =>
        selector.startsWith(':host')
          ? `.${scopeClass}${selector.slice(5)}`
          : `.${scopeClass} ${selector}`,
      );
      return `${selectors.join(',')}{${body(statement.declarations)}}`;
    })
    .join('\n');
}

/** Stable short hash (FNV-1a, base36) for scope class names. */
export function shortHash(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

export function scopeClassFor(definitionId: string, version: number): string {
  return `fdc-${shortHash(`${definitionId}@${version}`)}`;
}

/** Container style keys (camelCase) the property panel and agent can set. */
export const CONTAINER_STYLE_KEYS: Record<string, string> = {
  background: 'background',
  backgroundImage: 'background-image',
  color: 'color',
  borderColor: 'border-color',
  borderWidth: 'border-width',
  borderStyle: 'border-style',
  borderRadius: 'border-radius',
  opacity: 'opacity',
  boxShadow: 'box-shadow',
  fontSize: 'font-size',
  fontWeight: 'font-weight',
  fontFamily: 'font-family',
  textAlign: 'text-align',
};

/** Validates a style key/value pair of a container. Returns an error or null. */
export function checkContainerStyle(
  key: string,
  value: unknown,
): string | null {
  const property = CONTAINER_STYLE_KEYS[key];
  if (!property) return `Style "${key}" is not supported on containers`;
  if (typeof value !== 'string' && typeof value !== 'number')
    return 'Style values must be strings or numbers';
  if (typeof value === 'number' && !Number.isFinite(value))
    return 'Style value must be finite';
  return checkCssValue(property, String(value));
}
