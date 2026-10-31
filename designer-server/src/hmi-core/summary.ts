/**
 * Compact, bounded views of a document for the AI agent.
 */
import { ancestorsOf, buildParentIndex, subtreeIds } from './document';
import type {
  ComponentResolver,
  DocNode,
  NodeId,
  ScreenDocument,
} from './types';

export interface NodeSummary {
  id: NodeId;
  name: string;
  type: DocNode['type'];
  component?: string;
  layout?: DocNode['layout'];
  variant?: DocNode['variant'];
  placement: DocNode['placement'];
  size: string;
  props?: DocNode['props'];
  style?: DocNode['style'];
  bindings?: Record<string, string>;
  actions?: string[];
  children?: NodeId[];
  locked?: boolean;
  hidden?: boolean;
  /** Children omitted because of the size budget. */
  truncatedChildren?: number;
}

function sizeText(node: DocNode): string {
  const axis = (spec: DocNode['size']['width']) =>
    spec.mode === 'fixed' ? String(Math.round(spec.value)) : spec.mode;
  return `${axis(node.size.width)}x${axis(node.size.height)}`;
}

function clipProps(props: DocNode['props']): DocNode['props'] {
  if (!props) return undefined;
  const result: NonNullable<DocNode['props']> = {};
  for (const [key, value] of Object.entries(props)) {
    if (typeof value === 'string')
      result[key] = value.length > 120 ? `${value.slice(0, 117)}…` : value;
    else if (value !== null && typeof value === 'object') {
      const text = JSON.stringify(value);
      result[key] =
        text.length > 160
          ? `[${Array.isArray(value) ? 'array' : 'object'} ${text.length} chars]`
          : value;
    } else result[key] = value;
  }
  return result;
}

export function summarizeNode(
  node: DocNode,
  includeChildren = true,
): NodeSummary {
  return {
    id: node.id,
    name: node.name,
    type: node.type,
    ...(node.component
      ? { component: `${node.component.id}@${node.component.version}` }
      : {}),
    ...(node.layout ? { layout: node.layout } : {}),
    ...(node.variant ? { variant: node.variant } : {}),
    placement: node.placement,
    size: sizeText(node),
    ...(node.props && Object.keys(node.props).length
      ? { props: clipProps(node.props) }
      : {}),
    ...(node.style && Object.keys(node.style).length
      ? { style: node.style }
      : {}),
    ...(node.bindings && Object.keys(node.bindings).length
      ? {
          bindings: Object.fromEntries(
            Object.entries(node.bindings).map(([target, binding]) => [
              target,
              `${binding.mode}:${binding.tagId}`,
            ]),
          ),
        }
      : {}),
    ...(node.actions?.length
      ? {
          actions: node.actions.map(
            (action) =>
              `${action.event}->${action.type}${action.target ? `(${action.target})` : ''}`,
          ),
        }
      : {}),
    ...(includeChildren && node.children?.length
      ? { children: node.children }
      : {}),
    ...(node.locked ? { locked: true } : {}),
    ...(node.visible === false ? { hidden: true } : {}),
  };
}

/**
 * Breadth-first outline of the document limited to `maxNodes`, always
 * including the focus nodes (selection), their ancestors and their children.
 */
export function outlineDocument(
  doc: ScreenDocument,
  options: { maxNodes?: number; focus?: NodeId[] } = {},
): { nodes: NodeSummary[]; total: number; truncated: boolean } {
  const maxNodes = options.maxNodes ?? 300;
  const parents = buildParentIndex(doc.nodes);
  const included = new Set<NodeId>();
  for (const id of options.focus ?? []) {
    if (!doc.nodes[id]) continue;
    included.add(id);
    ancestorsOf(id, parents).forEach((ancestor) => included.add(ancestor));
    (doc.nodes[id].children ?? []).forEach((child) => included.add(child));
  }
  const queue: NodeId[] = [doc.rootId];
  while (queue.length && included.size < maxNodes) {
    const id = queue.shift()!;
    included.add(id);
    for (const child of doc.nodes[id]?.children ?? []) queue.push(child);
  }
  const nodes = [...included]
    .filter((id) => doc.nodes[id])
    .map((id) => {
      const node = doc.nodes[id];
      const summary = summarizeNode(node);
      const hidden = (node.children ?? []).filter(
        (child) => !included.has(child),
      ).length;
      if (hidden) summary.truncatedChildren = hidden;
      return summary;
    });
  const total = Object.keys(doc.nodes).length;
  return { nodes, total, truncated: total > nodes.length };
}

export function readSubtree(
  doc: ScreenDocument,
  id: NodeId,
  maxNodes = 200,
): NodeSummary[] {
  return subtreeIds(doc.nodes, id)
    .slice(0, maxNodes)
    .map((nodeId) => summarizeNode(doc.nodes[nodeId]));
}

/** Short catalog entry used in agent prompts. */
export function catalogEntry(
  resolver: ComponentResolver,
  ref: { id: string; version: number },
) {
  const record = resolver(ref);
  if (!record) return undefined;
  const manifest = record.source.manifest;
  return {
    ref: `${record.definitionId}@${record.version}`,
    key: record.key,
    name: record.name,
    kind: record.source.kind,
    category: record.category,
    status: record.status,
    description: manifest.ai?.description ?? record.description,
    props: Object.fromEntries(
      Object.entries(manifest.props).map(([name, spec]) => [
        name,
        `${spec.type}${spec.bindable ? ' bindable' : ''}${spec.options ? ` (${spec.options.join('|')})` : ''}`,
      ]),
    ),
    styleProps: Object.keys(manifest.styleProps ?? {}),
    events: (manifest.events ?? []).map((event) => event.name),
    size: manifest.size,
  };
}
