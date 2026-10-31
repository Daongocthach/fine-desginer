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
import {
  expressionMembers,
  expressionRoots,
  parseExpression,
  type ExprNode,
} from './expr';
import {
  ALLOWED_ELEMENTS,
  DENIED_ELEMENT_HINT,
  GLOBAL_ATTRIBUTES,
  HTML_ATTRIBUTES,
  NON_INTERPOLATED,
  PRIMITIVE_ATTRIBUTES,
  PRIMITIVES,
  SVG_ATTRIBUTES,
  URL_REF_ATTRIBUTES,
  VOID_ELEMENTS,
} from './template-allowlists';
import { parseMarkup, RawElement, splitInterpolation } from './template-parser';
import type { ComponentManifest, Issue } from './types';
import { checkUrl } from './url-policy';
export {
  MAX_RENDERED_NODES,
  instantiateTemplate,
} from './template-instantiate';
export type {
  VNode,
  InstantiateContext,
  InstantiateResult,
} from './template-instantiate';

export const MAX_TEMPLATE_LENGTH = 64 * 1024;
export const MAX_TEMPLATE_NODES = 1500;
export const MAX_TEMPLATE_DEPTH = 32;
export const MAX_TEMPLATE_EXPRESSIONS = 400;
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
  | {
      k: 'prim';
      name: 'fd-slot' | 'fd-chart' | 'fd-table' | 'fd-input';
      attrs: TemplateAttr[];
      ifExpr?: ExprNode;
      children: [];
    };

export interface CompiledTemplate {
  nodes: TemplateNode[];
  issues: Issue[];
  /** Declared events actually emitted by the template. */
  events: string[];
  slots: string[];
  /** Props read by expressions. */
  propsRead: string[];
}

export interface TemplateCompileOptions {
  manifest?: ComponentManifest;
}

/** Parses and validates a template. `issues` contains every problem found. */
export function compileTemplate(
  source: string,
  options: TemplateCompileOptions = {},
): CompiledTemplate {
  const issues: Issue[] = [];
  const events = new Set<string>();
  const slots = new Set<string>();
  const propsRead = new Set<string>();
  const declaredProps = options.manifest
    ? new Set(Object.keys(options.manifest.props))
    : undefined;
  const declaredEvents = options.manifest
    ? new Set((options.manifest.events ?? []).map((event) => event.name))
    : undefined;
  const declaredSlots = options.manifest
    ? new Set(options.manifest.slots ?? [])
    : undefined;
  let nodeCount = 0;
  let expressionCount = 0;
  const error = (path: string, message: string) =>
    issues.push({ path, message, severity: 'error' });

  if (typeof source !== 'string' || source.trim() === '') {
    return {
      nodes: [],
      issues: [
        { path: 'template', message: 'Template is empty', severity: 'error' },
      ],
      events: [],
      slots: [],
      propsRead: [],
    };
  }
  if (source.length > MAX_TEMPLATE_LENGTH) {
    return {
      nodes: [],
      issues: [
        {
          path: 'template',
          message: `Template exceeds ${MAX_TEMPLATE_LENGTH} bytes`,
          severity: 'error',
        },
      ],
      events: [],
      slots: [],
      propsRead: [],
    };
  }

  const compileExpression = (
    text: string,
    path: string,
  ): ExprNode | undefined => {
    expressionCount += 1;
    if (expressionCount > MAX_TEMPLATE_EXPRESSIONS) {
      if (expressionCount === MAX_TEMPLATE_EXPRESSIONS + 1)
        error(path, `Template exceeds ${MAX_TEMPLATE_EXPRESSIONS} expressions`);
      return undefined;
    }
    try {
      const expr = parseExpression(text);
      for (const root of expressionRoots(expr)) {
        if (!['props', 'quality', 'size'].includes(root))
          error(
            path,
            `Unknown variable "${root}" in {{ ${text} }} (use props, quality or size)`,
          );
      }
      for (const member of expressionMembers(expr, 'props')) {
        propsRead.add(member);
        if (declaredProps && !declaredProps.has(member))
          error(path, `props.${member} is not declared in the manifest`);
      }
      return expr;
    } catch (cause) {
      error(
        path,
        cause instanceof Error
          ? `${cause.message} in "${text}"`
          : 'Invalid expression',
      );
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

  const visit = (
    raw: RawElement | string,
    path: string,
    depth: number,
    inSvg: boolean,
  ): TemplateNode | null => {
    nodeCount += 1;
    if (nodeCount === MAX_TEMPLATE_NODES + 1)
      error('template', `Template exceeds ${MAX_TEMPLATE_NODES} nodes`);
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
          error(
            here,
            `Attribute "${attr.name}" is not supported on <${raw.tag}>`,
          );
          continue;
        }
        attrs.push({
          name: attr.name,
          parts: compileParts(attr.value ?? '', here),
        });
      }
      if (
        raw.children.some(
          (child) => typeof child !== 'string' || child.trim() !== '',
        )
      )
        error(here, `<${raw.tag}> cannot have children`);
      const staticAttr = (name: string) => {
        const found = attrs.find((attr) => attr.name === name);
        return found && found.parts.every((part) => typeof part === 'string')
          ? found.parts.join('')
          : undefined;
      };
      if (raw.tag === 'fd-slot') {
        const name = staticAttr('name') ?? 'default';
        if (declaredSlots && !declaredSlots.has(name))
          error(here, `Slot "${name}" is not declared in the manifest`);
        slots.add(name);
      }
      if (raw.tag === 'fd-input') {
        const event = staticAttr('event');
        if (event) {
          if (declaredEvents && !declaredEvents.has(event))
            error(here, `Event "${event}" is not declared in the manifest`);
          events.add(event);
        }
      }
      return {
        k: 'prim',
        name: raw.tag as 'fd-slot',
        attrs,
        ifExpr,
        children: [],
      };
    }
    if (!ALLOWED_ELEMENTS.has(raw.tag)) {
      error(
        here,
        DENIED_ELEMENT_HINT[raw.tag] ?? `Element <${raw.tag}> is not allowed`,
      );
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
        error(
          here,
          `Event handler attribute "${name}" is not allowed; use fd-event`,
        );
        continue;
      }
      if (name === 'fd-if') {
        node.ifExpr = compileExpression(value, here);
        continue;
      }
      if (name === 'fd-event') {
        if (!/^[a-z][a-zA-Z0-9]{0,39}$/.test(value))
          error(here, `Invalid event name "${value}"`);
        else if (declaredEvents && !declaredEvents.has(value))
          error(here, `Event "${value}" is not declared in the manifest`);
        node.event = value;
        events.add(value);
        continue;
      }
      if (name.startsWith('fd-class-')) {
        const className = name.slice('fd-class-'.length);
        if (!/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(className))
          error(here, `Invalid class name "${className}"`);
        const expr = compileExpression(value, here);
        if (expr) node.classToggles.push({ name: className, expr });
        continue;
      }
      if (name.startsWith('fd-style-')) {
        const property = name.slice('fd-style-'.length);
        if (!isAllowedCssProperty(property))
          error(here, `CSS property "${property}" is not allowed`);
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
        error(
          here,
          `"${name}" cannot contain {{ }}; use fd-class-*/fd-style-*`,
        );
        continue;
      }
      if (name === 'class') {
        for (const className of value.split(/\s+/).filter(Boolean)) {
          if (!/^[a-zA-Z_-][a-zA-Z0-9_-]*$/.test(className))
            error(here, `Invalid class name "${className}"`);
          else node.classes.push(className);
        }
        continue;
      }
      if (name === 'style') {
        for (const declaration of value.split(';')) {
          const colon = declaration.indexOf(':');
          if (colon <= 0) {
            if (declaration.trim())
              error(here, `Invalid style declaration "${declaration.trim()}"`);
            continue;
          }
          const property = declaration.slice(0, colon).trim().toLowerCase();
          const styleValue = declaration.slice(colon + 1).trim();
          const problem = !isAllowedCssProperty(property)
            ? `CSS property "${property}" is not allowed`
            : checkCssValue(property, styleValue);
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
    if (VOID_ELEMENTS.has(raw.tag) && raw.children.length)
      error(here, `<${raw.tag}> cannot have children`);
    if (raw.tag === 'img' && !raw.attrs.some((attr) => attr.name === 'alt')) {
      issues.push({
        path: here,
        message: '<img> should have an alt attribute',
        severity: 'warning',
      });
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
    error(
      'template',
      cause instanceof Error ? cause.message : 'Invalid template',
    );
  }
  const nodes = rawNodes
    .map((raw, index) => visit(raw, `template[${index}]`, 1, false))
    .filter(
      (node): node is TemplateNode =>
        node !== null &&
        !(
          node.k === 'text' &&
          node.parts.every(
            (part) => typeof part === 'string' && part.trim() === '',
          )
        ),
    );
  if (declaredEvents) {
    for (const event of declaredEvents) {
      if (!events.has(event))
        issues.push({
          path: 'manifest.events',
          message: `Event "${event}" is declared but never emitted (add fd-event)`,
          severity: 'warning',
        });
    }
  }
  return {
    nodes,
    issues,
    events: [...events],
    slots: [...slots],
    propsRead: [...propsRead],
  };
}

function checkStaticAttributeUrl(name: string, value: string): string | null {
  if (name === 'href' || name === 'xlink:href' || name === 'src') {
    if (value.startsWith('#'))
      return /^#[a-zA-Z][a-zA-Z0-9_-]*$/.test(value)
        ? null
        : 'Invalid fragment reference';
    return resolveUrlCheck(value);
  }
  if (URL_REF_ATTRIBUTES.has(name) && /url\s*\(/i.test(value)) {
    return /^url\(#[a-zA-Z][a-zA-Z0-9_-]*\)$/.test(value.trim())
      ? null
      : 'Only url(#id) references are allowed in presentation attributes';
  }
  return null;
}

function resolveUrlCheck(value: string): string | null {
  // Whether an asset exists in the project is checked with the other references.
  const check = checkUrl(value, ['asset', 'upload', 'data-image']);
  return check.ok ? null : (check.reason ?? 'URL is outside the asset policy');
}
