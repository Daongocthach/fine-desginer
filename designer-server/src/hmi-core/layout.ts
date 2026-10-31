/**
 * Deterministic layout conversion rules used by move, group/ungroup and
 * setLayout. Visual positions are kept when they can be computed (chains of
 * free canvases) or when the editor passes measured rectangles.
 */
import { buildParentIndex, layoutModeOf, type ParentIndex } from './document';
import type {
  ComponentResolver,
  ContainerLayout,
  DocNode,
  GridPlacement,
  NodeId,
  NodeSize,
  Placement,
} from './types';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function paddingOf(node: DocNode | undefined): number {
  return node?.layout?.padding ?? 0;
}

/**
 * Absolute top-left of a node's content box in screen pixels, when every
 * ancestor is a free canvas (content origin) — undefined otherwise.
 */
export function absoluteContentOrigin(
  nodes: Readonly<Record<NodeId, DocNode>>,
  id: NodeId,
  parents: ParentIndex = buildParentIndex(nodes),
): { x: number; y: number } | undefined {
  const position = absolutePosition(nodes, id, parents);
  if (!position) return undefined;
  const padding = paddingOf(nodes[id]);
  return { x: position.x + padding, y: position.y + padding };
}

/** Absolute top-left of a node (border box) when it is reachable through free canvases only. */
export function absolutePosition(
  nodes: Readonly<Record<NodeId, DocNode>>,
  id: NodeId,
  parents: ParentIndex = buildParentIndex(nodes),
): { x: number; y: number } | undefined {
  const parentId = parents.get(id);
  if (parentId === undefined) return { x: 0, y: 0 };
  const node = nodes[id];
  const parent = nodes[parentId];
  if (
    !node ||
    !parent ||
    node.placement.kind !== 'free' ||
    layoutModeOf(parent) !== 'free'
  )
    return undefined;
  const origin = absoluteContentOrigin(nodes, parentId, parents);
  if (!origin) return undefined;
  return { x: origin.x + node.placement.x, y: origin.y + node.placement.y };
}

export function fixedSizeOf(
  node: DocNode,
  axis: 'width' | 'height',
  fallback: number,
): number {
  const spec = node.size[axis];
  return spec.mode === 'fixed' ? spec.value : fallback;
}

function defaultDimension(
  node: DocNode,
  axis: 'width' | 'height',
  resolver?: ComponentResolver,
): number {
  if (node.component && resolver) {
    const manifest = resolver(node.component)?.source.manifest;
    if (manifest)
      return axis === 'width' ? manifest.size.width : manifest.size.height;
  }
  return axis === 'width' ? 200 : 120;
}

/** Converts fill/hug axes to fixed (free canvases need explicit sizes). */
export function sizeForFree(
  node: DocNode,
  rect: Rect | undefined,
  resolver?: ComponentResolver,
): NodeSize {
  const axis = (name: 'width' | 'height') =>
    node.size[name].mode === 'fixed'
      ? node.size[name]
      : {
          mode: 'fixed' as const,
          value: Math.max(
            1,
            Math.round(
              rect ? rect[name] : defaultDimension(node, name, resolver),
            ),
          ),
        };
  return { ...node.size, width: axis('width'), height: axis('height') };
}

/** First grid cell not covered by `occupied` (row-major), for a grid with `columns` columns. */
export function nextFreeGridCell(
  layout: Extract<ContainerLayout, { mode: 'grid' }>,
  occupied: readonly GridPlacement[],
  span = { columnSpan: 1, rowSpan: 1 },
): GridPlacement {
  const columns = layout.columns.length;
  const covered = (column: number, row: number) =>
    occupied.some(
      (cell) =>
        column >= cell.column &&
        column < cell.column + cell.columnSpan &&
        row >= cell.row &&
        row < cell.row + cell.rowSpan,
    );
  const columnSpan = Math.min(span.columnSpan, columns);
  for (let row = 1; row <= 48; row += 1) {
    for (let column = 1; column + columnSpan - 1 <= columns; column += 1) {
      let free = true;
      for (let dr = 0; dr < span.rowSpan && free; dr += 1)
        for (let dc = 0; dc < columnSpan && free; dc += 1)
          if (covered(column + dc, row + dr)) free = false;
      if (free)
        return { kind: 'grid', column, row, columnSpan, rowSpan: span.rowSpan };
    }
  }
  return { kind: 'grid', column: 1, row: 48, columnSpan: 1, rowSpan: 1 };
}

export interface ConversionInput {
  node: DocNode;
  target: DocNode;
  /** Absolute rect of the node as measured/known before the change. */
  rect?: Rect;
  /** Absolute content origin of the target container, if known. */
  targetOrigin?: { x: number; y: number };
  /** Grid cells already used in the target (excluding the node). */
  occupied?: GridPlacement[];
  /** Explicit placement requested by the caller (wins when it matches the mode). */
  requested?: Placement;
  resolver?: ComponentResolver;
}

export interface ConversionResult {
  placement: Placement;
  size: NodeSize;
  notes: string[];
}

/** Placement and size of `node` once it lives in `target`. */
export function convertPlacement(input: ConversionInput): ConversionResult {
  const { node, target } = input;
  const mode = layoutModeOf(target);
  const notes: string[] = [];
  const keepZ = node.placement.z !== undefined ? { z: node.placement.z } : {};
  if (input.requested && input.requested.kind === mode) {
    return {
      placement: input.requested,
      size:
        mode === 'free'
          ? sizeForFree(node, input.rect, input.resolver)
          : node.size,
      notes,
    };
  }
  if (mode === 'free') {
    let x = 0;
    let y = 0;
    if (input.rect && input.targetOrigin) {
      x = Math.round(input.rect.x - input.targetOrigin.x);
      y = Math.round(input.rect.y - input.targetOrigin.y);
    } else if (node.placement.kind === 'free' && !input.rect) {
      x = node.placement.x;
      y = node.placement.y;
      notes.push(`${node.name}: position kept relative to the new parent`);
    } else {
      notes.push(`${node.name}: placed at the top-left of the free canvas`);
    }
    const rotation =
      node.placement.kind === 'free' ? node.placement.rotation : undefined;
    return {
      placement: {
        kind: 'free',
        x,
        y,
        ...(rotation ? { rotation } : {}),
        ...keepZ,
      },
      size: sizeForFree(node, input.rect, input.resolver),
      notes,
    };
  }
  if (mode === 'flex') {
    if (node.placement.kind === 'free' && node.placement.rotation)
      notes.push(
        `${node.name}: rotation removed (not supported in flex layout)`,
      );
    return { placement: { kind: 'flex', ...keepZ }, size: node.size, notes };
  }
  const layout = target.layout as Extract<ContainerLayout, { mode: 'grid' }>;
  const span =
    node.placement.kind === 'grid'
      ? {
          columnSpan: node.placement.columnSpan,
          rowSpan: node.placement.rowSpan,
        }
      : undefined;
  const cell = nextFreeGridCell(layout, input.occupied ?? [], span);
  if (node.placement.kind === 'free' && node.placement.rotation)
    notes.push(`${node.name}: rotation removed (not supported in grid layout)`);
  return { placement: { ...cell, ...keepZ }, size: node.size, notes };
}

/**
 * Positions of children when a flex container becomes free and no measured
 * rectangles are given: children are laid out along the flex direction.
 */
export function stackedPositions(
  container: DocNode,
  children: DocNode[],
  resolver?: ComponentResolver,
): Record<NodeId, { x: number; y: number }> {
  const layout = container.layout;
  const gap = layout && layout.mode !== 'free' ? (layout.gap ?? 0) : 0;
  const row = layout?.mode === 'flex' ? layout.direction === 'row' : false;
  let offset = 0;
  const result: Record<NodeId, { x: number; y: number }> = {};
  for (const child of children) {
    result[child.id] = row ? { x: offset, y: 0 } : { x: 0, y: offset };
    const size = sizeForFree(child, undefined, resolver);
    const dimension = row ? size.width : size.height;
    offset += (dimension.mode === 'fixed' ? dimension.value : 100) + gap;
  }
  return result;
}
