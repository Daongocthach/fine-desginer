import type { ScreenDesignWidgetDto } from '../../screens/dto/save-screen-design.dto';
import {
  applyAutoLayout,
  contentRect,
  readAutoLayout,
  readLayoutItem,
} from './auto-layout';

/**
 * Geometry repairs for what models get wrong most: child positions written
 * relative to the parent, auto layout containers left at the catalog size,
 * and widgets running past their parent or the screen.
 */

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const MIN_SIZE = 8;

function rectOf(widget: ScreenDesignWidgetDto): Rect {
  const position = widget.position ?? {};
  return {
    x: position.x ?? 0,
    y: position.y ?? 0,
    width: position.width ?? 0,
    height: position.height ?? 0,
  };
}

function inside(rect: Rect, bound: Rect) {
  return (
    rect.x >= bound.x - 1 &&
    rect.y >= bound.y - 1 &&
    rect.x + rect.width <= bound.x + bound.width + 1 &&
    rect.y + rect.height <= bound.y + bound.height + 1
  );
}

function overlapArea(a: Rect, b: Rect) {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return width > 0 && height > 0 ? width * height : 0;
}

/**
 * Absolute position of a child the model placed at `x`/`y`. Models often
 * write offsets from the parent's corner; such a child lands outside its
 * parent, while the offset version lands inside it.
 */
export function absoluteChildPosition(
  parent: ScreenDesignWidgetDto,
  child: Rect,
): { x: number; y: number } {
  const bound = rectOf(parent);
  const shifted = { ...child, x: child.x + bound.x, y: child.y + bound.y };
  if (inside(child, bound) || (bound.x === 0 && bound.y === 0))
    return { x: child.x, y: child.y };
  const relative =
    inside(shifted, bound) ||
    overlapArea(shifted, bound) > overlapArea(child, bound);
  return relative ? { x: shifted.x, y: shifted.y } : { x: child.x, y: child.y };
}

/**
 * Sizes flex containers that were added without a width or height to their
 * children, deepest first, instead of the catalog default (a 320x220 GROUP
 * in a 72px header overflows it).
 */
export function hugContainers(
  widgets: ScreenDesignWidgetDto[],
  unsized: Map<string, { width: boolean; height: boolean }>,
) {
  const byParent = new Map<string, ScreenDesignWidgetDto[]>();
  for (const widget of widgets)
    if (widget.parentWidgetId) {
      const list = byParent.get(widget.parentWidgetId) ?? [];
      list.push(widget);
      byParent.set(widget.parentWidgetId, list);
    }
  for (const widget of [...widgets].reverse()) {
    const missing = unsized.get(widget.id!);
    const layout = readAutoLayout(widget.config);
    const kids = (byParent.get(widget.id!) ?? []).filter(
      (kid) => kid.type !== 'POPUP',
    );
    if (!missing || !layout || layout.mode !== 'flex' || !kids.length) continue;
    const rect = rectOf(widget);
    const inner = contentRect(rect, layout);
    const padX = rect.width - inner.width;
    const padY = rect.height - inner.height;
    const row = layout.direction === 'row';
    const sizes = kids.map(rectOf);
    const gaps = layout.gap * (kids.length - 1);
    const sum = (axis: 'width' | 'height') =>
      sizes.reduce((total, size) => total + size[axis], 0) + gaps;
    const max = (axis: 'width' | 'height') =>
      Math.max(...sizes.map((size) => size[axis]));
    const position = { ...widget.position };
    if (missing.width)
      position.width = Math.round((row ? sum('width') : max('width')) + padX);
    if (missing.height)
      position.height = Math.round(
        (row ? max('height') : sum('height')) + padY,
      );
    widget.position = position;
  }
}

function move(
  widget: ScreenDesignWidgetDto,
  dx: number,
  dy: number,
  byParent: Map<string, ScreenDesignWidgetDto[]>,
) {
  if (!dx && !dy) return;
  const position = { ...widget.position };
  position.x = (position.x ?? 0) + dx;
  position.y = (position.y ?? 0) + dy;
  widget.position = position;
  for (const kid of byParent.get(widget.id!) ?? []) move(kid, dx, dy, byParent);
}

/**
 * Keeps every widget inside its parent (the screen for top-level widgets):
 * flex rows/columns that overflow shrink their children along the main
 * axis, and anything still too big shrinks and moves back in, dragging its
 * children along. Returns the ids it changed.
 */
export function fitWidgets(
  widgets: ScreenDesignWidgetDto[],
  screen: { width: number; height: number },
  only?: ReadonlySet<string>,
): string[] {
  const may = (widget: ScreenDesignWidgetDto) => !only || only.has(widget.id!);
  const changed = new Set<string>();
  const byId = new Map(widgets.map((widget) => [widget.id!, widget]));
  const byParent = new Map<string, ScreenDesignWidgetDto[]>();
  const roots: ScreenDesignWidgetDto[] = [];
  for (const widget of widgets) {
    const parentId = widget.parentWidgetId;
    if (parentId && parentId !== widget.id && byId.has(parentId)) {
      const list = byParent.get(parentId) ?? [];
      list.push(widget);
      byParent.set(parentId, list);
    } else roots.push(widget);
  }
  const visited = new Set<string>();

  const fit = (widget: ScreenDesignWidgetDto, bound: Rect) => {
    if (visited.has(widget.id!)) return;
    visited.add(widget.id!);
    if (widget.type !== 'POPUP' && may(widget)) {
      const rect = rectOf(widget);
      const width = Math.max(
        Math.min(MIN_SIZE, rect.width),
        Math.min(rect.width, bound.width),
      );
      const height = Math.max(
        Math.min(MIN_SIZE, rect.height),
        Math.min(rect.height, bound.height),
      );
      if (width !== rect.width || height !== rect.height) {
        widget.position = { ...widget.position, width, height };
        changed.add(widget.id!);
      }
      const x = Math.min(
        Math.max(rect.x, bound.x),
        bound.x + bound.width - width,
      );
      const y = Math.min(
        Math.max(rect.y, bound.y),
        bound.y + bound.height - height,
      );
      if (x !== rect.x || y !== rect.y) {
        move(widget, Math.round(x - rect.x), Math.round(y - rect.y), byParent);
        changed.add(widget.id!);
      }
    }
    const kids = byParent.get(widget.id!) ?? [];
    const layout = readAutoLayout(widget.config);
    const inner = layout ? contentRect(rectOf(widget), layout) : rectOf(widget);
    if (layout?.mode === 'flex' && !layout.wrap)
      shrinkLine(kids, layout, inner);
    for (const kid of kids) fit(kid, inner);
  };

  const shrinkLine = (
    kids: ScreenDesignWidgetDto[],
    layout: NonNullable<ReturnType<typeof readAutoLayout>>,
    inner: Rect,
  ) => {
    const axis = layout.direction === 'row' ? 'width' : 'height';
    const flow = kids.filter(
      (kid) =>
        kid.type !== 'POPUP' &&
        may(kid) &&
        readLayoutItem(kid.config)[axis] !== 'fill',
    );
    const used =
      flow.reduce((total, kid) => total + rectOf(kid)[axis], 0) +
      layout.gap * Math.max(0, kids.length - 1);
    if (!flow.length || used <= inner[axis] + 1) return;
    const free = inner[axis] - layout.gap * Math.max(0, kids.length - 1);
    const scale =
      Math.max(0, free) / (used - layout.gap * Math.max(0, kids.length - 1));
    for (const kid of flow) {
      const size = Math.max(MIN_SIZE, Math.floor(rectOf(kid)[axis] * scale));
      resize(kid, axis, size);
    }
  };

  const resize = (
    kid: ScreenDesignWidgetDto,
    axis: 'width' | 'height',
    size: number,
  ) => {
    if (rectOf(kid)[axis] === size) return;
    kid.position = { ...kid.position, [axis]: size };
    changed.add(kid.id!);
  };

  const screenRect = { x: 0, y: 0, width: screen.width, height: screen.height };
  for (const root of roots) fit(root, screenRect);
  return [...changed];
}

/** Auto layout, then fitting, then auto layout again for the resized containers. */
export function relayoutAndFit(
  widgets: ScreenDesignWidgetDto[],
  screen: { width: number; height: number },
  only?: ReadonlySet<string>,
): string[] {
  const moved = new Set(applyAutoLayout(widgets, screen));
  const fitted = fitWidgets(widgets, screen, only);
  if (fitted.length)
    for (const id of [...fitted, ...applyAutoLayout(widgets, screen)])
      moved.add(id);
  return [...moved];
}
