/** Structural checks of document nodes: ids, graph, size, layout, placement and prop values. */
import { checkCssValue } from './css';
import type {
  NodeSize,
  Issue,
  ContainerLayout,
  Placement,
  NodeId,
  DocNode,
  ComponentResolver,
  ComponentManifest,
} from './types';

export const MAX_DOCUMENT_NODES = 5000;
export const MAX_DOCUMENT_DEPTH = 64;
export const MAX_CHILDREN = 2000;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NODE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_:.-]{0,99}$/;
export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}
function isFiniteNumber(
  value: unknown,
  min = -1e6,
  max = 1e6,
): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
  );
}
export function checkSize(
  size: NodeSize | undefined,
  path: string,
  issues: Issue[],
) {
  if (!size || typeof size !== 'object') {
    issues.push({ path, message: 'Size is required', severity: 'error' });
    return;
  }
  for (const axis of ['width', 'height'] as const) {
    const spec = size[axis];
    if (!spec || typeof spec !== 'object')
      issues.push({
        path: `${path}.${axis}`,
        message: 'Size axis is required',
        severity: 'error',
      });
    else if (spec.mode === 'fixed') {
      if (!isFiniteNumber(spec.value, 0, 100000))
        issues.push({
          path: `${path}.${axis}`,
          message: 'Fixed size must be 0..100000',
          severity: 'error',
        });
    } else if (spec.mode !== 'fill' && spec.mode !== 'hug') {
      issues.push({
        path: `${path}.${axis}`,
        message: 'Size mode must be fixed, fill or hug',
        severity: 'error',
      });
    }
  }
  for (const key of [
    'minWidth',
    'maxWidth',
    'minHeight',
    'maxHeight',
  ] as const) {
    if (size[key] !== undefined && !isFiniteNumber(size[key], 0, 100000))
      issues.push({
        path: `${path}.${key}`,
        message: `${key} must be 0..100000`,
        severity: 'error',
      });
  }
}
export function checkLayout(
  layout: ContainerLayout | undefined,
  path: string,
  issues: Issue[],
) {
  if (!layout || typeof layout !== 'object') {
    issues.push({
      path,
      message: 'Containers need a layout',
      severity: 'error',
    });
    return;
  }
  const numberField = (value: unknown, name: string) => {
    if (value !== undefined && !isFiniteNumber(value, 0, 10000))
      issues.push({
        path: `${path}.${name}`,
        message: `${name} must be 0..10000`,
        severity: 'error',
      });
  };
  numberField(layout.padding, 'padding');
  if (layout.mode === 'free') return;
  numberField(layout.gap, 'gap');
  if (layout.mode === 'flex') {
    if (layout.direction !== 'row' && layout.direction !== 'column')
      issues.push({
        path: `${path}.direction`,
        message: 'direction must be row or column',
        severity: 'error',
      });
    if (
      layout.align !== undefined &&
      !['start', 'center', 'end', 'stretch'].includes(layout.align)
    )
      issues.push({
        path: `${path}.align`,
        message: 'Invalid align',
        severity: 'error',
      });
    if (
      layout.justify !== undefined &&
      !['start', 'center', 'end', 'between', 'around', 'evenly'].includes(
        layout.justify,
      )
    )
      issues.push({
        path: `${path}.justify`,
        message: 'Invalid justify',
        severity: 'error',
      });
    return;
  }
  if (layout.mode === 'grid') {
    for (const key of ['columns', 'rows'] as const) {
      const tracks = layout[key];
      if (!Array.isArray(tracks) || tracks.length < 1 || tracks.length > 48) {
        issues.push({
          path: `${path}.${key}`,
          message: `${key} must list 1..48 tracks`,
          severity: 'error',
        });
        continue;
      }
      for (const track of tracks) {
        if (
          typeof track !== 'string' ||
          !/^(auto|min-content|max-content|\d{1,5}(\.\d+)?(px|fr|%)|minmax\(\d{1,5}px, ?\d{1,3}(\.\d+)?fr\))$/.test(
            track,
          )
        )
          issues.push({
            path: `${path}.${key}`,
            message: `Invalid track "${String(track)}"`,
            severity: 'error',
          });
      }
    }
    return;
  }
  issues.push({
    path: `${path}.mode`,
    message: 'Layout mode must be free, flex or grid',
    severity: 'error',
  });
}
export function checkPlacement(
  placement: Placement | undefined,
  parentMode: ContainerLayout['mode'],
  path: string,
  issues: Issue[],
) {
  if (!placement || typeof placement !== 'object') {
    issues.push({ path, message: 'Placement is required', severity: 'error' });
    return;
  }
  if (placement.kind !== parentMode) {
    issues.push({
      path,
      message: `Placement "${placement.kind}" does not match the parent layout "${parentMode}"`,
      severity: 'error',
    });
    return;
  }
  if (
    placement.z !== undefined &&
    !(Number.isInteger(placement.z) && Math.abs(placement.z) <= 10000)
  )
    issues.push({
      path: `${path}.z`,
      message: 'z must be an integer within ±10000',
      severity: 'error',
    });
  if (placement.kind === 'free') {
    if (!isFiniteNumber(placement.x) || !isFiniteNumber(placement.y))
      issues.push({
        path,
        message: 'x and y must be finite numbers within ±1e6',
        severity: 'error',
      });
    if (
      placement.rotation !== undefined &&
      !isFiniteNumber(placement.rotation, -360, 360)
    )
      issues.push({
        path: `${path}.rotation`,
        message: 'rotation must be within ±360',
        severity: 'error',
      });
  } else if (placement.kind === 'grid') {
    for (const key of ['column', 'row', 'columnSpan', 'rowSpan'] as const) {
      if (
        !Number.isInteger(placement[key]) ||
        placement[key] < 1 ||
        placement[key] > 48
      )
        issues.push({
          path: `${path}.${key}`,
          message: `${key} must be 1..48`,
          severity: 'error',
        });
    }
  } else if (
    placement.grow !== undefined &&
    !isFiniteNumber(placement.grow, 0, 100)
  ) {
    issues.push({
      path: `${path}.grow`,
      message: 'grow must be 0..100',
      severity: 'error',
    });
  }
}
/** Checks the node graph: ids, single parent, reachability, no cycles, depth. */
export function validateNodeGraph(
  nodes: Readonly<Record<NodeId, DocNode>>,
  rootId: NodeId,
  issues: Issue[],
  maxNodes = MAX_DOCUMENT_NODES,
) {
  const ids = Object.keys(nodes);
  if (ids.length > maxNodes)
    issues.push({
      path: 'nodes',
      message: `Too many nodes (max ${maxNodes})`,
      severity: 'error',
    });
  if (!nodes[rootId]) {
    issues.push({
      path: 'rootId',
      message: 'Root node does not exist',
      severity: 'error',
    });
    return;
  }
  const parentOf = new Map<NodeId, NodeId>();
  for (const id of ids) {
    const node = nodes[id];
    if (!node || typeof node !== 'object' || node.id !== id) {
      issues.push({
        path: `nodes.${id}`,
        message: 'Node key and id differ',
        severity: 'error',
      });
      continue;
    }
    if (!NODE_ID_RE.test(id))
      issues.push({
        path: `nodes.${id}`,
        message: 'Invalid node id',
        severity: 'error',
      });
    const children = node.children ?? [];
    if (!Array.isArray(children)) {
      issues.push({
        path: `nodes.${id}.children`,
        message: 'children must be an array',
        severity: 'error',
      });
      continue;
    }
    if (children.length > MAX_CHILDREN)
      issues.push({
        path: `nodes.${id}.children`,
        message: `Too many children (max ${MAX_CHILDREN})`,
        severity: 'error',
      });
    for (const child of children) {
      if (!nodes[child])
        issues.push({
          path: `nodes.${id}.children`,
          message: `Child "${child}" does not exist`,
          severity: 'error',
        });
      else if (parentOf.has(child))
        issues.push({
          path: `nodes.${child}`,
          message: 'Node has more than one parent',
          severity: 'error',
        });
      else if (child === rootId)
        issues.push({
          path: `nodes.${id}.children`,
          message: 'The root cannot be a child',
          severity: 'error',
        });
      else parentOf.set(child, id);
    }
  }
  // Reachability from the root also rules out cycles (a cycle is unreachable).
  const reached = new Set<NodeId>();
  const stack: Array<[NodeId, number]> = [[rootId, 1]];
  while (stack.length) {
    const [id, depth] = stack.pop()!;
    if (reached.has(id)) continue;
    reached.add(id);
    if (depth > MAX_DOCUMENT_DEPTH) {
      issues.push({
        path: `nodes.${id}`,
        message: `Tree is deeper than ${MAX_DOCUMENT_DEPTH}`,
        severity: 'error',
      });
      continue;
    }
    for (const child of nodes[id]?.children ?? [])
      if (nodes[child]) stack.push([child, depth + 1]);
  }
  for (const id of ids) {
    if (!reached.has(id))
      issues.push({
        path: `nodes.${id}`,
        message: 'Node is not reachable from the root (orphan or cycle)',
        severity: 'error',
      });
  }
}
export function manifestFor(
  node: DocNode,
  resolver: ComponentResolver | undefined,
): ComponentManifest | undefined {
  if (!resolver || !node.component) return undefined;
  return resolver(node.component)?.source.manifest;
}
export function checkPropValue(
  spec: ComponentManifest['props'][string],
  value: unknown,
): string | null {
  if (value === null) return null;
  switch (spec.type) {
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value))
        return 'must be a number';
      if (spec.min !== undefined && value < spec.min)
        return `must be ≥ ${spec.min}`;
      if (spec.max !== undefined && value > spec.max)
        return `must be ≤ ${spec.max}`;
      return null;
    case 'boolean':
      return typeof value === 'boolean' ? null : 'must be a boolean';
    case 'string':
      return typeof value === 'string' && value.length <= 10000
        ? null
        : 'must be a string (≤ 10000 chars)';
    case 'color':
      return typeof value === 'string' &&
        checkCssValue('color', value) === null &&
        value.length <= 100
        ? null
        : 'must be a CSS color';
    case 'enum':
      return typeof value === 'string' && (spec.options ?? []).includes(value)
        ? null
        : `must be one of ${(spec.options ?? []).join(', ')}`;
    case 'json':
      return null;
    default:
      return 'has an unknown type';
  }
}
