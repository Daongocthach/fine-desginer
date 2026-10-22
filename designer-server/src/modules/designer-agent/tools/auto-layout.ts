import type { ScreenDesignWidgetDto } from '../../screens/dto/save-screen-design.dto';

/**
 * Server copy of the designer auto layout engine
 * (designer-web/src/features/designer/utils/auto-layout.utils.ts). Containers
 * with `config.autoLayout` arrange their children (flex rows/columns with
 * wrap, or grids of `fr`/`px` tracks); `config.layoutItem` `fill` stretches a
 * freely placed widget over its parent. Geometry stays absolute screen pixels.
 * Agent proposals are applied on the server, so the agent lays out the
 * containers it creates here; keep both engines in step.
 */

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

type Axis = 'width' | 'height';
type Align = 'start' | 'center' | 'end' | 'stretch';
type Justify = 'start' | 'center' | 'end' | 'between';
type SizeMode = 'fixed' | 'fill';

interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface AutoLayoutConfig {
  mode: 'flex' | 'grid';
  direction: 'row' | 'column';
  gap: number;
  padding: number | Partial<Padding>;
  align: Align;
  justify: Justify;
  wrap: boolean;
  columns?: string[];
  rows?: string[];
}

interface LayoutItem {
  width?: SizeMode;
  height?: SizeMode;
  grow?: number;
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
  columnSpan?: number;
  rowSpan?: number;
  anchorX?: string;
  anchorY?: string;
}

/** Flat view of a widget the engine works on. */
interface Box extends Rect {
  id: string;
  type: string;
  name: string;
  parentId: string | null;
  config: Record<string, unknown>;
}

const ALIGNS = new Set(['start', 'center', 'end', 'stretch']);
const JUSTIFIES = new Set(['start', 'center', 'end', 'between']);
const ANCHORS_X = new Set(['left', 'center', 'right', 'stretch']);
const ANCHORS_Y = new Set(['top', 'center', 'bottom', 'stretch']);

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined;
}

function nonNegative(value: unknown): number | undefined {
  const number = finiteNumber(value);
  return number === undefined ? undefined : Math.max(0, number);
}

function sizeMode(value: unknown): SizeMode | undefined {
  return value === 'fixed' || value === 'fill' ? value : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** `1fr`, `2.5fr`, `240px` or a bare number of px; null for anything else. */
export function parseTrack(
  track: string,
): { unit: 'fr' | 'px'; value: number } | null {
  const match = /^\s*(\d+(?:\.\d+)?)\s*(fr|px)?\s*$/i.exec(track);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value)) return null;
  return { unit: match[2]?.toLowerCase() === 'fr' ? 'fr' : 'px', value };
}

function trackList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const tracks = value.filter(
    (track): track is string =>
      typeof track === 'string' && parseTrack(track) !== null,
  );
  return tracks.length ? tracks : undefined;
}

/** `config.autoLayout` of a container, or null when it has none (or it is malformed). */
export function readAutoLayout(
  config: Record<string, unknown> | undefined,
): AutoLayoutConfig | null {
  const value = config?.autoLayout;
  if (!isRecord(value)) return null;
  if (value.mode !== 'flex' && value.mode !== 'grid') return null;
  const padding = isRecord(value.padding)
    ? (value.padding as Partial<Padding>)
    : nonNegative(value.padding);
  return {
    mode: value.mode,
    direction: value.direction === 'column' ? 'column' : 'row',
    gap: nonNegative(value.gap) ?? 0,
    padding: padding ?? 0,
    align: ALIGNS.has(value.align as string) ? (value.align as Align) : 'start',
    justify: JUSTIFIES.has(value.justify as string)
      ? (value.justify as Justify)
      : 'start',
    wrap: value.wrap === true,
    columns: trackList(value.columns),
    rows: trackList(value.rows),
  };
}

/** `config.layoutItem` of a widget; unknown fields are dropped. */
export function readLayoutItem(
  config: Record<string, unknown> | undefined,
): LayoutItem {
  const value = config?.layoutItem;
  if (!isRecord(value)) return {};
  const item: LayoutItem = {};
  const width = sizeMode(value.width);
  const height = sizeMode(value.height);
  if (width) item.width = width;
  if (height) item.height = height;
  for (const key of [
    'grow',
    'minWidth',
    'maxWidth',
    'minHeight',
    'maxHeight',
  ] as const) {
    const number = nonNegative(value[key]);
    if (number !== undefined) item[key] = number;
  }
  for (const key of ['columnSpan', 'rowSpan'] as const) {
    const number = finiteNumber(value[key]);
    if (number !== undefined && number >= 1) item[key] = Math.floor(number);
  }
  if (ANCHORS_X.has(value.anchorX as string))
    item.anchorX = value.anchorX as string;
  if (ANCHORS_Y.has(value.anchorY as string))
    item.anchorY = value.anchorY as string;
  return item;
}

function resolvePadding(padding: AutoLayoutConfig['padding']): Padding {
  if (typeof padding === 'number')
    return { top: padding, right: padding, bottom: padding, left: padding };
  return {
    top: nonNegative(padding?.top) ?? 0,
    right: nonNegative(padding?.right) ?? 0,
    bottom: nonNegative(padding?.bottom) ?? 0,
    left: nonNegative(padding?.left) ?? 0,
  };
}

/**
 * Size mode of `axis` inside `parent`: an explicit `layoutItem` value wins;
 * otherwise grid cells fill, a flex `stretch` fills the cross axis, and
 * everything else keeps its size.
 */
function effectiveSizeMode(
  item: LayoutItem,
  parentLayout: AutoLayoutConfig | null,
  axis: Axis,
): SizeMode {
  const explicit = item[axis];
  if (explicit) return explicit;
  if (!parentLayout) return 'fixed';
  if (parentLayout.mode === 'grid') return 'fill';
  const crossAxis: Axis =
    parentLayout.direction === 'column' ? 'width' : 'height';
  return axis === crossAxis && parentLayout.align === 'stretch'
    ? 'fill'
    : 'fixed';
}

function clamp(
  value: number,
  min: number | undefined,
  max: number | undefined,
): number {
  let result = value;
  if (max !== undefined) result = Math.min(result, max);
  if (min !== undefined) result = Math.max(result, min);
  return Math.max(0, result);
}

export function contentRect(rect: Rect, layout: AutoLayoutConfig): Rect {
  const padding = resolvePadding(layout.padding);
  return {
    x: rect.x + padding.left,
    y: rect.y + padding.top,
    width: Math.max(0, rect.width - padding.left - padding.right),
    height: Math.max(0, rect.height - padding.top - padding.bottom),
  };
}

function overlaps(
  startA: number,
  sizeA: number,
  startB: number,
  sizeB: number,
): boolean {
  return startA < startB + sizeB && startB < startA + sizeA;
}

/** Children in reading order of their current geometry (line by line when wrapping or a grid). */
function readingOrder(
  items: Box[],
  layout: AutoLayoutConfig,
  index: Map<string, number>,
): Box[] {
  const column = layout.mode === 'flex' && layout.direction === 'column';
  const lines = layout.mode === 'grid' || layout.wrap;
  const tie = (a: Box, b: Box) =>
    (index.get(a.id) ?? 0) - (index.get(b.id) ?? 0);
  return [...items].sort((a, b) => {
    if (!lines) {
      const delta = column
        ? a.y + a.height / 2 - (b.y + b.height / 2)
        : a.x + a.width / 2 - (b.x + b.width / 2);
      return delta || tie(a, b);
    }
    if (column) {
      if (!overlaps(a.x, a.width, b.x, b.width)) return a.x - b.x || tie(a, b);
      return a.y - b.y || a.x - b.x || tie(a, b);
    }
    if (!overlaps(a.y, a.height, b.y, b.height)) return a.y - b.y || tie(a, b);
    return a.x - b.x || a.y - b.y || tie(a, b);
  });
}

interface FlexEntry {
  box: Box;
  basis: number;
  grow: number;
  fillMain: boolean;
  minMain?: number;
  maxMain?: number;
  fillCross: boolean;
  cross: number;
  minCross?: number;
  maxCross?: number;
  size: number;
}

/** Grows (free > 0) or shrinks (free < 0) the `fill` entries, honouring min/max. */
function distribute(entries: FlexEntry[], free: number) {
  let remaining = free;
  const active = new Set(
    entries.filter((entry) => entry.fillMain && (free < 0 || entry.grow > 0)),
  );
  while (active.size > 0 && Math.abs(remaining) > 0.01) {
    const growing = remaining > 0;
    const weights = new Map(
      [...active].map((entry) => [
        entry,
        growing ? entry.grow : Math.max(entry.size, 1),
      ]),
    );
    const total = [...weights.values()].reduce(
      (sum, weight) => sum + weight,
      0,
    );
    if (total <= 0) break;
    let used = 0;
    for (const [entry, weight] of weights) {
      const wanted = entry.size + (remaining * weight) / total;
      const next = clamp(wanted, entry.minMain, entry.maxMain);
      if (Math.abs(next - wanted) > 0.001) active.delete(entry);
      used += next - entry.size;
      entry.size = next;
    }
    remaining -= used;
    if (Math.abs(used) < 0.001) break;
  }
}

function flexLayout(
  layout: AutoLayoutConfig,
  inner: Rect,
  items: Box[],
): Map<string, Rect> {
  const row = layout.direction !== 'column';
  const mainAxis: Axis = row ? 'width' : 'height';
  const crossAxis: Axis = row ? 'height' : 'width';
  const gap = layout.gap;
  const mainSize = inner[mainAxis];
  const crossSize = inner[crossAxis];
  const entries: FlexEntry[] = items.map((box) => {
    const item = readLayoutItem(box.config);
    const minMain = row ? item.minWidth : item.minHeight;
    const maxMain = row ? item.maxWidth : item.maxHeight;
    const minCross = row ? item.minHeight : item.minWidth;
    const maxCross = row ? item.maxHeight : item.maxWidth;
    const fillMain = effectiveSizeMode(item, layout, mainAxis) === 'fill';
    const basis = fillMain
      ? clamp(0, minMain, maxMain)
      : clamp(box[mainAxis], minMain, maxMain);
    return {
      box,
      basis,
      size: basis,
      grow: fillMain ? (item.grow ?? 1) : 0,
      fillMain,
      minMain,
      maxMain,
      fillCross: effectiveSizeMode(item, layout, crossAxis) === 'fill',
      cross: clamp(box[crossAxis], minCross, maxCross),
      minCross,
      maxCross,
    };
  });

  const lines: FlexEntry[][] = [];
  let line: FlexEntry[] = [];
  let used = 0;
  for (const entry of entries) {
    const needed = (line.length ? gap : 0) + entry.basis;
    if (layout.wrap && line.length && used + needed > mainSize + 0.01) {
      lines.push(line);
      line = [];
      used = 0;
    }
    used += (line.length ? gap : 0) + entry.basis;
    line.push(entry);
  }
  if (line.length) lines.push(line);

  const lineCross = lines.map((current) =>
    layout.wrap
      ? Math.max(
          0,
          ...current.map((entry) =>
            entry.fillCross ? (entry.minCross ?? 0) : entry.cross,
          ),
        )
      : crossSize,
  );
  if (layout.wrap) {
    const stretchable = lines.map((current) =>
      current.some((entry) => entry.fillCross),
    );
    const count = stretchable.filter(Boolean).length;
    const extra =
      crossSize -
      lineCross.reduce((sum, size) => sum + size, 0) -
      gap * Math.max(0, lines.length - 1);
    if (count > 0 && extra > 0)
      lines.forEach((_, index) => {
        if (stretchable[index]) lineCross[index] += extra / count;
      });
  }

  const result = new Map<string, Rect>();
  let crossOffset = 0;
  lines.forEach((current, lineIndex) => {
    const freeSpace = () =>
      mainSize -
      current.reduce((sum, entry) => sum + entry.size, 0) -
      gap * (current.length - 1);
    distribute(current, freeSpace());
    const remaining = Math.max(0, freeSpace());
    let offset = 0;
    let spacing = gap;
    if (layout.justify === 'center') offset = remaining / 2;
    else if (layout.justify === 'end') offset = remaining;
    else if (layout.justify === 'between' && current.length > 1)
      spacing = gap + remaining / (current.length - 1);
    const crossLine = lineCross[lineIndex];
    for (const entry of current) {
      const cross = entry.fillCross
        ? clamp(crossLine, entry.minCross, entry.maxCross)
        : entry.cross;
      const free = crossLine - cross;
      const crossStart =
        layout.align === 'center'
          ? free / 2
          : layout.align === 'end'
            ? free
            : 0;
      const main = (row ? inner.x : inner.y) + offset;
      const crossPosition =
        (row ? inner.y : inner.x) + crossOffset + crossStart;
      result.set(
        entry.box.id,
        row
          ? { x: main, y: crossPosition, width: entry.size, height: cross }
          : { x: crossPosition, y: main, width: cross, height: entry.size },
      );
      offset += entry.size + spacing;
    }
    crossOffset += crossLine + gap;
  });
  return result;
}

/** Start and size of each track sharing `size` (fixed px first, then `fr`). */
function resolveTracks(
  tracks: string[],
  size: number,
  gap: number,
): Array<{ start: number; size: number }> {
  const parsed = tracks.map(
    (track) => parseTrack(track) ?? { unit: 'fr' as const, value: 1 },
  );
  const fixed = parsed.reduce(
    (sum, track) => sum + (track.unit === 'px' ? track.value : 0),
    0,
  );
  const fractions = parsed.reduce(
    (sum, track) => sum + (track.unit === 'fr' ? track.value : 0),
    0,
  );
  const free = Math.max(0, size - fixed - gap * Math.max(0, tracks.length - 1));
  let start = 0;
  return parsed.map((track) => {
    const trackSize =
      track.unit === 'px'
        ? track.value
        : fractions > 0
          ? (free * track.value) / fractions
          : 0;
    const result = { start, size: trackSize };
    start += trackSize + gap;
    return result;
  });
}

function gridLayout(
  layout: AutoLayoutConfig,
  inner: Rect,
  items: Box[],
): Map<string, Rect> {
  const columns = layout.columns?.length ? layout.columns : ['1fr'];
  const columnCount = columns.length;
  const gap = layout.gap;
  const occupied = new Set<string>();
  const cells = items.map((box) => {
    const item = readLayoutItem(box.config);
    const columnSpan = Math.min(item.columnSpan ?? 1, columnCount);
    const rowSpan = Math.max(1, Math.min(item.rowSpan ?? 1, 48));
    for (let row = 0; ; row += 1) {
      for (let column = 0; column + columnSpan <= columnCount; column += 1) {
        let free = true;
        for (let r = 0; r < rowSpan && free; r += 1)
          for (let c = 0; c < columnSpan && free; c += 1)
            if (occupied.has(`${row + r}:${column + c}`)) free = false;
        if (!free) continue;
        for (let r = 0; r < rowSpan; r += 1)
          for (let c = 0; c < columnSpan; c += 1)
            occupied.add(`${row + r}:${column + c}`);
        return { box, item, row, column, rowSpan, columnSpan };
      }
    }
  });
  const rowCount = Math.max(1, ...cells.map((cell) => cell.row + cell.rowSpan));
  const rows = [...(layout.rows ?? [])];
  while (rows.length < rowCount) rows.push('1fr');
  const columnTracks = resolveTracks(columns, inner.width, gap);
  const rowTracks = resolveTracks(rows, inner.height, gap);

  const result = new Map<string, Rect>();
  for (const cell of cells) {
    const first = columnTracks[cell.column];
    const last = columnTracks[cell.column + cell.columnSpan - 1];
    const top = rowTracks[cell.row];
    const bottom = rowTracks[cell.row + cell.rowSpan - 1];
    const area = {
      x: inner.x + first.start,
      y: inner.y + top.start,
      width: last.start + last.size - first.start,
      height: bottom.start + bottom.size - top.start,
    };
    const place = (axis: Axis) => {
      const fill = effectiveSizeMode(cell.item, layout, axis) === 'fill';
      const min = axis === 'width' ? cell.item.minWidth : cell.item.minHeight;
      const max = axis === 'width' ? cell.item.maxWidth : cell.item.maxHeight;
      const size = fill
        ? clamp(area[axis], min, max)
        : Math.min(clamp(cell.box[axis], min, max), area[axis]);
      const free = area[axis] - size;
      const start =
        layout.align === 'center'
          ? free / 2
          : layout.align === 'end'
            ? free
            : 0;
      return { start: (axis === 'width' ? area.x : area.y) + start, size };
    };
    const horizontal = place('width');
    const vertical = place('height');
    result.set(cell.box.id, {
      x: horizontal.start,
      y: vertical.start,
      width: horizontal.size,
      height: vertical.size,
    });
  }
  return result;
}

/** Integer geometry whose right/bottom edges are rounded too, so neighbours never overlap or gap. */
function roundRect(rect: Rect): Rect {
  const x = Math.round(rect.x);
  const y = Math.round(rect.y);
  return {
    x,
    y,
    width: Math.max(1, Math.round(rect.x + rect.width) - x),
    height: Math.max(1, Math.round(rect.y + rect.height) - y),
  };
}

type AnchorMode = 'start' | 'center' | 'end' | 'stretch';

const ANCHOR_MODE: Record<string, AnchorMode> = {
  left: 'start',
  top: 'start',
  center: 'center',
  right: 'end',
  bottom: 'end',
  stretch: 'stretch',
};

/** One axis of an anchored widget: keep its distance to the anchored edge(s) of `ref` on `next`. */
function anchorAxis(
  start: number,
  size: number,
  ref: { start: number; size: number },
  next: { start: number; size: number },
  mode: AnchorMode,
): { start: number; size: number } {
  if (mode === 'end')
    return {
      start: next.start + next.size - (ref.start + ref.size - start),
      size,
    };
  if (mode === 'center')
    return {
      start: next.start + next.size / 2 + (start - ref.start - ref.size / 2),
      size,
    };
  if (mode === 'stretch')
    return {
      start: next.start + (start - ref.start),
      size: Math.max(1, size + next.size - ref.size),
    };
  return { start: next.start + (start - ref.start), size };
}

function toBox(widget: ScreenDesignWidgetDto): Box {
  const position = widget.position ?? {};
  return {
    id: widget.id!,
    type: (widget.type ?? '').toUpperCase(),
    name: widget.name ?? '',
    parentId: widget.parentWidgetId ?? null,
    config: widget.config ?? {},
    x: position.x ?? 0,
    y: position.y ?? 0,
    width: position.width ?? 0,
    height: position.height ?? 0,
  };
}

/** Whether any widget carries auto layout settings. */
export function hasAutoLayout(widgets: ScreenDesignWidgetDto[]): boolean {
  return widgets.some(
    (widget) => widget.config?.autoLayout || widget.config?.layoutItem,
  );
}

/**
 * Lays out every auto layout container of `widgets`, top-down, and writes the
 * computed geometry into their positions. Returns the ids that moved.
 */
export function applyAutoLayout(
  widgets: ScreenDesignWidgetDto[],
  screen: { width: number; height: number },
): string[] {
  if (!hasAutoLayout(widgets)) return [];
  const boxes = widgets.map(toBox);
  const byId = new Map(boxes.map((box) => [box.id, box]));
  const order = new Map(boxes.map((box, index) => [box.id, index]));
  const children = new Map<string | null, Box[]>();
  for (const box of boxes) {
    const parentId =
      box.parentId && box.parentId !== box.id && byId.has(box.parentId)
        ? box.parentId
        : null;
    const list = children.get(parentId);
    if (list) list.push(box);
    else children.set(parentId, [box]);
  }

  const rects = new Map<string, Rect>();
  const visited = new Set<string>();

  const layoutChildren = (parent: Box | null, before: Rect, after: Rect) => {
    const kids = children.get(parent?.id ?? null) ?? [];
    if (kids.length === 0) return;
    const layout = parent ? readAutoLayout(parent.config) : null;
    const flowKids = layout ? kids.filter((kid) => kid.type !== 'POPUP') : [];
    const computed = layout
      ? (layout.mode === 'grid' ? gridLayout : flexLayout)(
          layout,
          contentRect(after, layout),
          readingOrder(flowKids, layout, order),
        )
      : new Map<string, Rect>();
    const dx = after.x - before.x;
    const dy = after.y - before.y;
    for (const kid of kids) {
      if (visited.has(kid.id)) continue;
      visited.add(kid.id);
      let rect = computed.get(kid.id);
      if (!rect) {
        // Free placement: follow the parent, or stretch over it on `fill` axes.
        const item = readLayoutItem(kid.config);
        rect = {
          x: kid.x + dx,
          y: kid.y + dy,
          width: kid.width,
          height: kid.height,
        };
        const templateKey =
          kid.config.layoutTemplateKey ??
          (kid.name === 'rightSidebar'
            ? 'rightSidebar'
            : kid.name === 'Sidebar' || kid.name === 'leftSidebar'
              ? 'leftSidebar'
              : undefined);
        if (templateKey === 'rightSidebar' && !parent) {
          rect = {
            ...rect,
            x: Math.max(0, after.x + after.width - rect.width),
          };
        } else if (templateKey === 'leftSidebar' && !parent) {
          rect = { ...rect, x: after.x };
        } else if (item.width === 'fill') {
          rect = { ...rect, x: after.x, width: after.width };
        }
        if (item.height === 'fill') {
          if (
            !parent &&
            (templateKey === 'leftSidebar' || templateKey === 'rightSidebar') &&
            kid.y > 0
          ) {
            rect = {
              ...rect,
              y: kid.y,
              height: Math.max(0, after.height - kid.y),
            };
          } else {
            rect = { ...rect, y: after.y, height: after.height };
          }
        }
        if (parent && (item.anchorX || item.anchorY)) {
          if (item.anchorX && item.width !== 'fill') {
            const axis = anchorAxis(
              kid.x,
              kid.width,
              { start: before.x, size: before.width },
              { start: after.x, size: after.width },
              ANCHOR_MODE[item.anchorX],
            );
            rect = { ...rect, x: axis.start, width: axis.size };
          }
          if (item.anchorY && item.height !== 'fill') {
            const axis = anchorAxis(
              kid.y,
              kid.height,
              { start: before.y, size: before.height },
              { start: after.y, size: after.height },
              ANCHOR_MODE[item.anchorY],
            );
            rect = { ...rect, y: axis.start, height: axis.size };
          }
        }
      }
      const rounded = roundRect(rect);
      rects.set(kid.id, rounded);
      layoutChildren(
        kid,
        { x: kid.x, y: kid.y, width: kid.width, height: kid.height },
        rounded,
      );
    }
  };

  const screenRect = { x: 0, y: 0, width: screen.width, height: screen.height };
  layoutChildren(null, screenRect, screenRect);

  const moved: string[] = [];
  for (const widget of widgets) {
    const rect = rects.get(widget.id!);
    const box = byId.get(widget.id!)!;
    if (
      !rect ||
      (rect.x === box.x &&
        rect.y === box.y &&
        rect.width === box.width &&
        rect.height === box.height)
    )
      continue;
    widget.position = { ...widget.position, ...rect };
    moved.push(widget.id!);
  }
  return moved;
}
