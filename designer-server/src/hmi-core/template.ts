/**
 * Controlled template syntax for HTML/SVG component definitions.
 *
 * A strict XML-like parser builds an AST that is checked against allow-lists
 * of elements and attributes. Templates are never passed to `innerHTML`: the
 * renderer turns the instantiated tree (`VNode`) into framework elements, so
 * what was validated is exactly what is rendered.
 *
 * Syntax:
 * - `{{ expr }}` in text and in allowed attribute values.
 * - `fd-if="expr"` renders the element only when truthy.
 * - `fd-class-<name>="expr"` toggles class `<name>`.
 * - `fd-style-<property>="expr"` sets an allow-listed CSS property.
 * - `fd-event="click"` marks the element as the source of a declared event.
 * - `<fd-slot name="x"/>` renders instance children assigned to slot `x`.
 * - `<fd-chart>`, `<fd-table>`, `<fd-input>`: trusted primitives.
 */
import { checkCssValue, isAllowedCssProperty } from './css';
import { evaluate, ExprError, expressionMembers, expressionRoots, parseExpression, truthy, type ExprNode } from './expr';
import type { ComponentManifest, Issue } from './types';
import { checkUrl, resolveUrl } from './url-policy';

export const MAX_TEMPLATE_LENGTH = 64 * 1024;
export const MAX_TEMPLATE_NODES = 1500;
export const MAX_TEMPLATE_DEPTH = 32;
export const MAX_TEMPLATE_EXPRESSIONS = 400;
export const MAX_RENDERED_NODES = 5000;

const HTML_ELEMENTS = [
  'div', 'span', 'p', 'strong', 'em', 'b', 'i', 'small', 'label', 'ul', 'ol', 'li', 'table', 'thead', 'tbody',
  'tfoot', 'tr', 'td', 'th', 'br', 'hr', 'img', 'button', 'section', 'header', 'footer', 'h1', 'h2', 'h3', 'h4',
];
const SVG_ELEMENTS = [
  'svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan', 'defs',
  'linearGradient', 'radialGradient', 'stop', 'clipPath', 'mask', 'pattern', 'use', 'image', 'title', 'desc',
  'symbol', 'marker', 'filter', 'feGaussianBlur', 'feDropShadow', 'feOffset', 'feMerge', 'feMergeNode', 'feFlood',
  'feComposite', 'feColorMatrix', 'feBlend',
];
const ALLOWED_ELEMENTS = new Set([...HTML_ELEMENTS, ...SVG_ELEMENTS]);
const VOID_ELEMENTS = new Set(['br', 'hr', 'img']);
const PRIMITIVES = new Set(['fd-slot', 'fd-chart', 'fd-table', 'fd-input']);
const DENIED_ELEMENT_HINT: Record<string, string> = {
  script: 'Scripts are not allowed in templates',
  style: 'Put CSS in the definition stylesheet, not in a <style> element',
  iframe: 'Embedded frames are not allowed',
  foreignObject: 'foreignObject is not allowed',
  a: 'Links are not allowed; use a declared event and a navigate action',
  input: 'Use the <fd-input> primitive',
  animate: 'SMIL animation is not allowed; use CSS animations',
  set: 'SMIL animation is not allowed; use CSS animations',
  animateTransform: 'SMIL animation is not allowed; use CSS animations',
  animateMotion: 'SMIL animation is not allowed; use CSS animations',
};

const GLOBAL_ATTRIBUTES = new Set(['class', 'id', 'style', 'title', 'role']);
const HTML_ATTRIBUTES = new Set(['colspan', 'rowspan', 'src', 'alt', 'width', 'height', 'type', 'disabled', 'for']);
const SVG_ATTRIBUTES = new Set([
  'viewBox', 'preserveAspectRatio', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'fx', 'fy', 'd',
  'points', 'width', 'height', 'transform', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
  'stroke-dasharray', 'stroke-dashoffset', 'stroke-miterlimit', 'opacity', 'fill-opacity', 'stroke-opacity',
  'fill-rule', 'clip-rule', 'offset', 'stop-color', 'stop-opacity', 'gradientUnits', 'gradientTransform',
  'patternUnits', 'patternTransform', 'clipPathUnits', 'maskUnits', 'clip-path', 'mask', 'filter', 'href',
  'text-anchor', 'dominant-baseline', 'font-size', 'font-weight', 'font-family', 'letter-spacing', 'dx', 'dy',
  'textLength', 'pathLength', 'vector-effect', 'markerWidth', 'markerHeight', 'refX', 'refY', 'orient',
  'marker-start', 'marker-mid', 'marker-end', 'stdDeviation', 'in', 'in2', 'result', 'flood-color',
  'flood-opacity', 'operator', 'values', 'mode', 'shape-rendering', 'paint-order', 'visibility', 'display',
  'xmlns',
]);
const URL_REF_ATTRIBUTES = new Set(['fill', 'stroke', 'clip-path', 'mask', 'filter', 'marker-start', 'marker-mid', 'marker-end']);
const ID_LIST_ATTRIBUTES = new Set(['aria-labelledby', 'aria-describedby', 'aria-controls', 'for']);
const NON_INTERPOLATED = new Set(['id', 'class', 'style', 'xmlns']);
const PRIMITIVE_ATTRIBUTES: Record<string, Set<string>> = {
  'fd-slot': new Set(['name']),
  'fd-chart': new Set(['value', 'series', 'min', 'max', 'color', 'points', 'label', 'class']),
  'fd-table': new Set(['rows', 'columns', 'class']),
  'fd-input': new Set(['kind', 'value', 'min', 'max', 'step', 'event', 'disabled', 'placeholder', 'class']),
};

export type TemplatePart = string | { expr: ExprNode; source: string };

export interface TemplateAttr {
  name: string;
  parts: TemplatePart[];
}

export type TemplateNode =
  | { k: 'text'; parts: TemplatePart[] }
  | {
      k: 'el';
      tag: string;
      attrs: TemplateAttr[];
      classes: string[];
      classToggles: Array<{ name: string; expr: ExprNode }>;
      style: Array<[string, string]>;
      styleBindings: Array<{ property: string; expr: ExprNode }>;
      ifExpr?: ExprNode;
      event?: string;
      children: TemplateNode[];
    }
  | { k: 'prim'; name: 'fd-slot' | 'fd-chart' | 'fd-table' | 'fd-input'; attrs: TemplateAttr[]; ifExpr?: ExprNode; children: [] };

export interface CompiledTemplate {
  nodes: TemplateNode[];
  issues: Issue[];
  /** Declared events actually emitted by the template. */
  events: string[];
  slots: string[];
  /** Props read by expressions. */
  propsRead: string[];
}

interface RawElement {
  tag: string;
  attrs: Array<{ name: string; value: string | null }>;
  children: Array<RawElement | string>;
  line: number;
}

class TemplateSyntaxError extends Error {}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]{1,6}|#[0-9]{1,7}|[a-zA-Z]{2,8});/g, (match, body: string) => {
    if (body.startsWith('#x')) return safeCodePoint(parseInt(body.slice(2), 16));
    if (body.startsWith('#')) return safeCodePoint(parseInt(body.slice(1), 10));
    const value = ENTITIES[body];
    if (value === undefined) throw new TemplateSyntaxError(`Unknown entity ${match}`);
    return value;
  });
}

function safeCodePoint(code: number): string {
  if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return '\ufffd';
  return String.fromCodePoint(code);
}

/** Strict markup parser: quoted attributes, explicit closing (except void elements). */
function parseMarkup(source: string): Array<RawElement | string> {
  const root: RawElement = { tag: '#root', attrs: [], children: [], line: 1 };
  const stack: RawElement[] = [root];
  let i = 0;
  const lineAt = (index: number) => source.slice(0, index).split('\n').length;
  while (i < source.length) {
    const lt = source.indexOf('<', i);
    const textEnd = lt === -1 ? source.length : lt;
    if (textEnd > i) {
      const text = source.slice(i, textEnd);
      if (text.trim() !== '') stack[stack.length - 1].children.push(decodeEntities(text));
      else if (text.length > 0 && stack.length > 1) stack[stack.length - 1].children.push(' ');
      i = textEnd;
      continue;
    }
    if (source.startsWith('<!--', i)) {
      const end = source.indexOf('-->', i + 4);
      if (end === -1) throw new TemplateSyntaxError(`Unterminated comment (line ${lineAt(i)})`);
      i = end + 3;
      continue;
    }
    if (source[i + 1] === '!' || source[i + 1] === '?')
      throw new TemplateSyntaxError(`Declarations, CDATA and processing instructions are not allowed (line ${lineAt(i)})`);
    if (source[i + 1] === '/') {
      const match = /^<\/([a-zA-Z][a-zA-Z0-9-]*)\s*>/.exec(source.slice(i));
      if (!match) throw new TemplateSyntaxError(`Malformed closing tag (line ${lineAt(i)})`);
      const current = stack.pop();
      if (!current || current.tag !== match[1] || stack.length === 0)
        throw new TemplateSyntaxError(`Unexpected </${match[1]}> (line ${lineAt(i)})`);
      i += match[0].length;
      continue;
    }
    const open = /^<([a-zA-Z][a-zA-Z0-9-]*)/.exec(source.slice(i));
    if (!open) throw new TemplateSyntaxError(`Unexpected "<" (line ${lineAt(i)}); write &lt; in text`);
    const element: RawElement = { tag: open[1], attrs: [], children: [], line: lineAt(i) };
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
      const attr = /^([a-zA-Z_:][-a-zA-Z0-9_:.]*)(\s*=\s*("([^"]*)"|'([^']*)'))?/.exec(source.slice(i));
      if (!attr) throw new TemplateSyntaxError(`Malformed attribute in <${element.tag}> (line ${element.line}); values must be quoted`);
      const value = attr[2] === undefined ? null : (attr[4] ?? attr[5] ?? '');
      if (value !== null && value.includes('<')) throw new TemplateSyntaxError(`"<" in attribute value (line ${element.line})`);
      if (element.attrs.some((existing) => existing.name === attr[1]))
        throw new TemplateSyntaxError(`Duplicate attribute ${attr[1]} (line ${element.line})`);
      element.attrs.push({ name: attr[1], value: value === null ? null : decodeEntities(value) });
      i += attr[0].length;
      if (i >= source.length) throw new TemplateSyntaxError(`Unterminated <${element.tag}>`);
    }
    stack[stack.length - 1].children.push(element);
    if (!selfClosing && !VOID_ELEMENTS.has(element.tag)) stack.push(element);
  }
  if (stack.length > 1) throw new TemplateSyntaxError(`<${stack[stack.length - 1].tag}> is not closed (line ${stack[stack.length - 1].line})`);
  return root.children;
}

function splitInterpolation(text: string): Array<string | { source: string }> {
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
    if (end === -1) throw new TemplateSyntaxError('Unterminated {{ interpolation');
    parts.push({ source: text.slice(start + 2, end).trim() });
    i = end + 2;
  }
  return parts;
}

export interface TemplateCompileOptions {
  manifest?: ComponentManifest;
}

/** Parses and validates a template. `issues` contains every problem found. */
export function compileTemplate(source: string, options: TemplateCompileOptions = {}): CompiledTemplate {
  const issues: Issue[] = [];
  const events = new Set<string>();
  const slots = new Set<string>();
  const propsRead = new Set<string>();
  const declaredProps = options.manifest ? new Set(Object.keys(options.manifest.props)) : undefined;
  const declaredEvents = options.manifest ? new Set((options.manifest.events ?? []).map((event) => event.name)) : undefined;
  const declaredSlots = options.manifest ? new Set(options.manifest.slots ?? []) : undefined;
  let nodeCount = 0;
  let expressionCount = 0;
  const error = (path: string, message: string) => issues.push({ path, message, severity: 'error' });

  if (typeof source !== 'string' || source.trim() === '') {
    return { nodes: [], issues: [{ path: 'template', message: 'Template is empty', severity: 'error' }], events: [], slots: [], propsRead: [] };
  }
  if (source.length > MAX_TEMPLATE_LENGTH) {
    return { nodes: [], issues: [{ path: 'template', message: `Template exceeds ${MAX_TEMPLATE_LENGTH} bytes`, severity: 'error' }], events: [], slots: [], propsRead: [] };
  }

  const compileExpression = (text: string, path: string): ExprNode | undefined => {
    expressionCount += 1;
    if (expressionCount > MAX_TEMPLATE_EXPRESSIONS) {
      if (expressionCount === MAX_TEMPLATE_EXPRESSIONS + 1) error(path, `Template exceeds ${MAX_TEMPLATE_EXPRESSIONS} expressions`);
      return undefined;
    }
    try {
      const expr = parseExpression(text);
      for (const root of expressionRoots(expr)) {
        if (!['props', 'quality', 'size'].includes(root)) error(path, `Unknown variable "${root}" in {{ ${text} }} (use props, quality or size)`);
      }
      for (const member of expressionMembers(expr, 'props')) {
        propsRead.add(member);
        if (declaredProps && !declaredProps.has(member)) error(path, `props.${member} is not declared in the manifest`);
      }
      return expr;
    } catch (cause) {
      error(path, cause instanceof Error ? `${cause.message} in "${text}"` : 'Invalid expression');
      return undefined;
    }
  };

  const compileParts = (text: string, path: string): TemplatePart[] => {
    const parts: TemplatePart[] = [];
    for (const part of splitInterpolation(text)) {
      if (typeof part === 'string') parts.push(part);
      else {
        const expr = compileExpression(part.source, path);
        if (expr) parts.push({ expr, source: part.source });
      }
    }
    return parts;
  };

  const visit = (raw: RawElement | string, path: string, depth: number, inSvg: boolean): TemplateNode | null => {
    nodeCount += 1;
    if (nodeCount === MAX_TEMPLATE_NODES + 1) error('template', `Template exceeds ${MAX_TEMPLATE_NODES} nodes`);
    if (nodeCount > MAX_TEMPLATE_NODES) return null;
    if (depth > MAX_TEMPLATE_DEPTH) {
      error(path, `Template is nested deeper than ${MAX_TEMPLATE_DEPTH}`);
      return null;
    }
    if (typeof raw === 'string') {
      try {
        return { k: 'text', parts: compileParts(raw, path) };
      } catch (cause) {
        error(path, cause instanceof Error ? cause.message : 'Invalid text');
        return null;
      }
    }
    const here = `${path}/${raw.tag}(line ${raw.line})`;
    if (PRIMITIVES.has(raw.tag)) {
      const allowed = PRIMITIVE_ATTRIBUTES[raw.tag];
      const attrs: TemplateAttr[] = [];
      let ifExpr: ExprNode | undefined;
      for (const attr of raw.attrs) {
        if (attr.name === 'fd-if') {
          ifExpr = attr.value ? compileExpression(attr.value, here) : undefined;
          continue;
        }
        if (!allowed.has(attr.name)) {
          error(here, `Attribute "${attr.name}" is not supported on <${raw.tag}>`);
          continue;
        }
        attrs.push({ name: attr.name, parts: compileParts(attr.value ?? '', here) });
      }
      if (raw.children.some((child) => typeof child !== 'string' || child.trim() !== ''))
        error(here, `<${raw.tag}> cannot have children`);
      const staticAttr = (name: string) => {
        const found = attrs.find((attr) => attr.name === name);
        return found && found.parts.every((part) => typeof part === 'string') ? found.parts.join('') : undefined;
      };
      if (raw.tag === 'fd-slot') {
        const name = staticAttr('name') ?? 'default';
        if (declaredSlots && !declaredSlots.has(name)) error(here, `Slot "${name}" is not declared in the manifest`);
        slots.add(name);
      }
      if (raw.tag === 'fd-input') {
        const event = staticAttr('event');
        if (event) {
          if (declaredEvents && !declaredEvents.has(event)) error(here, `Event "${event}" is not declared in the manifest`);
          events.add(event);
        }
      }
      return { k: 'prim', name: raw.tag as 'fd-slot', attrs, ifExpr, children: [] };
    }
    if (!ALLOWED_ELEMENTS.has(raw.tag)) {
      error(here, DENIED_ELEMENT_HINT[raw.tag] ?? `Element <${raw.tag}> is not allowed`);
      return null;
    }
    const svg = inSvg || raw.tag === 'svg';
    const node: Extract<TemplateNode, { k: 'el' }> = {
      k: 'el',
      tag: raw.tag,
      attrs: [],
      classes: [],
      classToggles: [],
      style: [],
      styleBindings: [],
      children: [],
    };
    for (const attr of raw.attrs) {
      const name = attr.name;
      const value = attr.value ?? '';
      if (/^on/i.test(name)) {
        error(here, `Event handler attribute "${name}" is not allowed; use fd-event`);
        continue;
      }
      if (name === 'fd-if') {
        node.ifExpr = compileExpression(value, here);
        continue;
      }
      if (name === 'fd-event') {
        if (!/^[a-z][a-zA-Z0-9]{0,39}$/.test(value)) error(here, `Invalid event name "${value}"`);
        else if (declaredEvents && !declaredEvents.has(value)) error(here, `Event "${value}" is not declared in the manifest`);
        node.event = value;
        events.add(value);
        continue;
      }
      if (name.startsWith('fd-class-')) {
        const className = name.slice('fd-class-'.length);
        if (!/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(className)) error(here, `Invalid class name "${className}"`);
        const expr = compileExpression(value, here);
        if (expr) node.classToggles.push({ name: className, expr });
        continue;
      }
      if (name.startsWith('fd-style-')) {
        const property = name.slice('fd-style-'.length);
        if (!isAllowedCssProperty(property)) error(here, `CSS property "${property}" is not allowed`);
        const expr = compileExpression(value, here);
        if (expr) node.styleBindings.push({ property, expr });
        continue;
      }
      if (name.startsWith('fd-')) {
        error(here, `Unknown directive "${name}"`);
        continue;
      }
      const allowed =
        GLOBAL_ATTRIBUTES.has(name) ||
        /^aria-[a-z]+$/.test(name) ||
        (/^data-[a-z][a-z0-9-]*$/.test(name) && !name.startsWith('data-fd')) ||
        (svg ? SVG_ATTRIBUTES.has(name) : HTML_ATTRIBUTES.has(name)) ||
        name === 'xlink:href';
      if (!allowed) {
        error(here, `Attribute "${name}" is not allowed on <${raw.tag}>`);
        continue;
      }
      if (NON_INTERPOLATED.has(name) && value.includes('{{')) {
        error(here, `"${name}" cannot contain {{ }}; use fd-class-*/fd-style-*`);
        continue;
      }
      if (name === 'class') {
        for (const className of value.split(/\s+/).filter(Boolean)) {
          if (!/^[a-zA-Z_-][a-zA-Z0-9_-]*$/.test(className)) error(here, `Invalid class name "${className}"`);
          else node.classes.push(className);
        }
        continue;
      }
      if (name === 'style') {
        for (const declaration of value.split(';')) {
          const colon = declaration.indexOf(':');
          if (colon <= 0) {
            if (declaration.trim()) error(here, `Invalid style declaration "${declaration.trim()}"`);
            continue;
          }
          const property = declaration.slice(0, colon).trim().toLowerCase();
          const styleValue = declaration.slice(colon + 1).trim();
          const problem = !isAllowedCssProperty(property) ? `CSS property "${property}" is not allowed` : checkCssValue(property, styleValue);
          if (problem) error(here, problem);
          else node.style.push([property, styleValue]);
        }
        continue;
      }
      if (name === 'id' && !/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(value)) {
        error(here, `Invalid id "${value}"`);
        continue;
      }
      if (name === 'type' && raw.tag === 'button' && value !== 'button') {
        error(here, 'Buttons must use type="button"');
        continue;
      }
      const parts = compileParts(value, here);
      // Static URLs are checked now; dynamic ones are checked when rendering.
      if (parts.every((part) => typeof part === 'string')) {
        const problem = checkStaticAttributeUrl(name, value);
        if (problem) {
          error(here, problem);
          continue;
        }
      }
      node.attrs.push({ name: name === 'xlink:href' ? 'href' : name, parts });
    }
    if (VOID_ELEMENTS.has(raw.tag) && raw.children.length) error(here, `<${raw.tag}> cannot have children`);
    if (raw.tag === 'img' && !raw.attrs.some((attr) => attr.name === 'alt')) {
      issues.push({ path: here, message: '<img> should have an alt attribute', severity: 'warning' });
    }
    raw.children.forEach((child, index) => {
      const compiled = visit(child, `${here}[${index}]`, depth + 1, svg);
      if (compiled) node.children.push(compiled);
    });
    return node;
  };

  let rawNodes: Array<RawElement | string> = [];
  try {
    rawNodes = parseMarkup(source);
  } catch (cause) {
    error('template', cause instanceof Error ? cause.message : 'Invalid template');
  }
  const nodes = rawNodes
    .map((raw, index) => visit(raw, `template[${index}]`, 1, false))
    .filter((node): node is TemplateNode => node !== null && !(node.k === 'text' && node.parts.every((part) => typeof part === 'string' && part.trim() === '')));
  if (declaredEvents) {
    for (const event of declaredEvents) {
      if (!events.has(event)) issues.push({ path: 'manifest.events', message: `Event "${event}" is declared but never emitted (add fd-event)`, severity: 'warning' });
    }
  }
  return { nodes, issues, events: [...events], slots: [...slots], propsRead: [...propsRead] };
}

function checkStaticAttributeUrl(name: string, value: string): string | null {
  if (name === 'href' || name === 'xlink:href' || name === 'src') {
    if (value.startsWith('#')) return /^#[a-zA-Z][a-zA-Z0-9_-]*$/.test(value) ? null : 'Invalid fragment reference';
    return resolveUrlCheck(value);
  }
  if (URL_REF_ATTRIBUTES.has(name) && /url\s*\(/i.test(value)) {
    return /^url\(#[a-zA-Z][a-zA-Z0-9_-]*\)$/.test(value.trim()) ? null : 'Only url(#id) references are allowed in presentation attributes';
  }
  return null;
}

function resolveUrlCheck(value: string): string | null {
  // Whether an asset exists in the project is checked with the other references.
  const check = checkUrl(value, ['asset', 'upload', 'data-image']);
  return check.ok ? null : (check.reason ?? 'URL is outside the asset policy');
}

/* ------------------------------------------------------------------------- */
/* Instantiation                                                              */
/* ------------------------------------------------------------------------- */

export type VNode =
  | string
  | {
      tag: string;
      attrs: Record<string, string>;
      className?: string;
      style?: Record<string, string>;
      event?: string;
      children: VNode[];
    }
  | { slot: string }
  | { primitive: 'fd-chart' | 'fd-table' | 'fd-input'; props: Record<string, unknown>; key: string };

export interface InstantiateContext {
  scope: { props: Record<string, unknown>; quality: Record<string, string>; size: { width: number; height: number } };
  /** Unique per rendered instance; prefixes template IDs. */
  domScope: string;
  assetUrls?: Readonly<Record<string, string>>;
}

export interface InstantiateResult {
  nodes: VNode[];
  /** Runtime problems (e.g. a dynamic URL outside the policy), deduplicated. */
  warnings: string[];
  count: number;
}

function stringify(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'object') return '';
  return String(value);
}

/**
 * Evaluates a compiled template for one instance. Pure: the same input gives
 * the same tree on the server (render checks) and in the browser.
 */
export function instantiateTemplate(compiled: CompiledTemplate, context: InstantiateContext): InstantiateResult {
  const warnings = new Set<string>();
  let count = 0;
  let primitiveIndex = 0;
  const { scope, domScope } = context;
  const evalExpr = (expr: ExprNode): unknown => {
    try {
      return evaluate(expr, scope);
    } catch (cause) {
      warnings.add(cause instanceof ExprError ? cause.message : 'Expression failed');
      return undefined;
    }
  };
  const evalParts = (parts: TemplatePart[]): unknown => {
    if (parts.length === 1 && typeof parts[0] !== 'string') return evalExpr(parts[0].expr);
    return parts.map((part) => (typeof part === 'string' ? part : stringify(evalExpr(part.expr)))).join('');
  };
  const scopeId = (id: string) => `${domScope}-${id}`;
  const attributeValue = (name: string, raw: string): string | undefined => {
    if (name === 'id') return scopeId(raw);
    if (ID_LIST_ATTRIBUTES.has(name)) return raw.split(/\s+/).filter(Boolean).map(scopeId).join(' ');
    if (name === 'href' || name === 'src') {
      if (raw.startsWith('#')) return /^#[a-zA-Z][a-zA-Z0-9_-]*$/.test(raw) ? `#${scopeId(raw.slice(1))}` : undefined;
      const url = resolveUrl(raw, context.assetUrls);
      if (!url && raw) warnings.add(`URL "${raw.slice(0, 60)}" is outside the asset policy`);
      return url;
    }
    if (URL_REF_ATTRIBUTES.has(name) && /url\s*\(/i.test(raw)) {
      const match = /^url\(#([a-zA-Z][a-zA-Z0-9_-]*)\)$/.exec(raw.trim());
      if (!match) {
        warnings.add(`Attribute ${name} contains a disallowed url()`);
        return undefined;
      }
      return `url(#${scopeId(match[1])})`;
    }
    if (/javascript:|vbscript:|data:/i.test(raw)) {
      warnings.add(`Attribute ${name} contains a disallowed value`);
      return undefined;
    }
    return raw;
  };
  const visit = (node: TemplateNode): VNode[] => {
    if (count > MAX_RENDERED_NODES) return [];
    count += 1;
    if (node.k === 'text') return [stringify(evalParts(node.parts))];
    if (node.ifExpr && !truthy(evalExpr(node.ifExpr))) return [];
    if (node.k === 'prim') {
      if (node.name === 'fd-slot') {
        const name = node.attrs.find((attr) => attr.name === 'name');
        return [{ slot: name ? stringify(evalParts(name.parts)) || 'default' : 'default' }];
      }
      const props: Record<string, unknown> = {};
      for (const attr of node.attrs) props[attr.name] = evalParts(attr.parts);
      primitiveIndex += 1;
      return [{ primitive: node.name, props, key: `${node.name}-${primitiveIndex}` }];
    }
    const attrs: Record<string, string> = {};
    for (const attr of node.attrs) {
      const value = attributeValue(attr.name, stringify(evalParts(attr.parts)));
      if (value !== undefined) attrs[attr.name] = value;
    }
    const classes = [...node.classes];
    for (const toggle of node.classToggles) if (truthy(evalExpr(toggle.expr))) classes.push(toggle.name);
    let style: Record<string, string> | undefined;
    if (node.style.length || node.styleBindings.length) {
      style = {};
      for (const [property, value] of node.style) style[property] = value;
      for (const binding of node.styleBindings) {
        const value = stringify(evalExpr(binding.expr));
        if (value === '') continue;
        const problem = checkCssValue(binding.property, value);
        if (problem) warnings.add(`fd-style-${binding.property}: ${problem}`);
        else style[binding.property] = value;
      }
    }
    const children: VNode[] = [];
    for (const child of node.children) children.push(...visit(child));
    return [
      {
        tag: node.tag,
        attrs,
        className: classes.length ? classes.join(' ') : undefined,
        style,
        event: node.event,
        children,
      },
    ];
  };
  const nodes: VNode[] = [];
  for (const node of compiled.nodes) nodes.push(...visit(node));
  if (count > MAX_RENDERED_NODES) warnings.add(`Rendered output exceeds ${MAX_RENDERED_NODES} nodes`);
  return { nodes, warnings: [...warnings], count };
}

