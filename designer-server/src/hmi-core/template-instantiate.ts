/** Instantiates a compiled template (template.ts) into a VNode tree for the renderer. */
import { ID_LIST_ATTRIBUTES, URL_REF_ATTRIBUTES } from './template-allowlists';
import type { CompiledTemplate, TemplateNode, TemplatePart } from './template';
import { type ExprNode, evaluate, ExprError, truthy } from './expr';
import { checkCssValue } from './css';
import { resolveUrl } from './url-policy';

export const MAX_RENDERED_NODES = 5000;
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
  | {
      primitive: 'fd-chart' | 'fd-table' | 'fd-input';
      props: Record<string, unknown>;
      key: string;
    };
export interface InstantiateContext {
  scope: {
    props: Record<string, unknown>;
    quality: Record<string, string>;
    size: { width: number; height: number };
  };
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
export function stringify(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number')
    return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'object') return '';
  return String(value);
}
/**
 * Evaluates a compiled template for one instance. Pure: the same input gives
 * the same tree on the server (render checks) and in the browser.
 */

export function instantiateTemplate(
  compiled: CompiledTemplate,
  context: InstantiateContext,
): InstantiateResult {
  const warnings = new Set<string>();
  let count = 0;
  let primitiveIndex = 0;
  const { scope, domScope } = context;
  const evalExpr = (expr: ExprNode): unknown => {
    try {
      return evaluate(expr, scope);
    } catch (cause) {
      warnings.add(
        cause instanceof ExprError ? cause.message : 'Expression failed',
      );
      return undefined;
    }
  };
  const evalParts = (parts: TemplatePart[]): unknown => {
    if (parts.length === 1 && typeof parts[0] !== 'string')
      return evalExpr(parts[0].expr);
    return parts
      .map((part) =>
        typeof part === 'string' ? part : stringify(evalExpr(part.expr)),
      )
      .join('');
  };
  const scopeId = (id: string) => `${domScope}-${id}`;
  const attributeValue = (name: string, raw: string): string | undefined => {
    if (name === 'id') return scopeId(raw);
    if (ID_LIST_ATTRIBUTES.has(name))
      return raw.split(/\s+/).filter(Boolean).map(scopeId).join(' ');
    if (name === 'href' || name === 'src') {
      if (raw.startsWith('#'))
        return /^#[a-zA-Z][a-zA-Z0-9_-]*$/.test(raw)
          ? `#${scopeId(raw.slice(1))}`
          : undefined;
      const url = resolveUrl(raw, context.assetUrls);
      if (!url && raw)
        warnings.add(`URL "${raw.slice(0, 60)}" is outside the asset policy`);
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
        return [
          {
            slot: name
              ? stringify(evalParts(name.parts)) || 'default'
              : 'default',
          },
        ];
      }
      const props: Record<string, unknown> = {};
      for (const attr of node.attrs) props[attr.name] = evalParts(attr.parts);
      primitiveIndex += 1;
      return [
        { primitive: node.name, props, key: `${node.name}-${primitiveIndex}` },
      ];
    }
    const attrs: Record<string, string> = {};
    for (const attr of node.attrs) {
      const value = attributeValue(attr.name, stringify(evalParts(attr.parts)));
      if (value !== undefined) attrs[attr.name] = value;
    }
    const classes = [...node.classes];
    for (const toggle of node.classToggles)
      if (truthy(evalExpr(toggle.expr))) classes.push(toggle.name);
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
  if (count > MAX_RENDERED_NODES)
    warnings.add(`Rendered output exceeds ${MAX_RENDERED_NODES} nodes`);
  return { nodes, warnings: [...warnings], count };
}
