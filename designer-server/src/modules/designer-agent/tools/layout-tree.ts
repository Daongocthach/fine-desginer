import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { ScreenDesignWidgetDto } from '../../screens/dto/save-screen-design.dto';
import type { Rect } from './auto-layout-config';
import {
  STATE_COLORS,
  keepsNaturalWidth,
  leafSpec,
  type LeafSpec,
} from './layout-tree-leaves';
import {
  isContainer,
  type LayoutNode,
  type Padding,
} from './layout-tree-parse';
import { optString, type ToolArgs } from './tool-args';
import { normalizeWidgetConfig } from './widget-config';

/**
 * Compiles a layout tree into native widgets: every container becomes a PANEL
 * with auto layout, every widget gets an explicit size computed here (widths
 * top-down, natural heights bottom-up, spare height to `height:"fill"`), so
 * the model never writes coordinates. Positions follow the same rules as the
 * auto layout engine, which runs again afterwards.
 */

const GAP = 16;
const CARD_GAP = 12;
const ZERO: Padding = { top: 0, right: 0, bottom: 0, left: 0 };
const TITLED: Padding = { top: 56, right: 16, bottom: 16, left: 16 };
const PLAIN: Padding = { top: 16, right: 16, bottom: 16, left: 16 };

export interface CompiledLayout {
  widgets: ScreenDesignWidgetDto[];
  /** Tag bindings to apply once the widgets are in the draft. */
  binds: { widgetId: string; property: string; tag: string; unit?: string }[];
  series: { widgetId: string; tags: string[] }[];
  links: { widgetId: string; screen: string }[];
  contentHeight: number;
}

type Mode = 'column' | 'row' | 'grid';
interface Measured {
  node: LayoutNode;
  mode?: Mode;
  pad: Padding;
  gap: number;
  columns: number;
  spec?: LeafSpec;
  /** Metric pieces (label, value, caption) built as a small column. */
  metric?: { label?: string; value: string; caption?: string };
  children: Measured[];
}

function prepare(
  node: LayoutNode,
  defaults: (type: string) => { width: number; height: number } | undefined,
  insideCard: boolean,
): Measured {
  if (node.kind === 'metric') {
    const props = node.props;
    const str = (key: string) => {
      const value = props[key];
      return typeof value === 'string' || typeof value === 'number'
        ? String(value)
        : undefined;
    };
    // A state keyword (ok, warn, ...) is not text to show; a real status phrase is.
    const status = str('status');
    const shown = status && !(status.toLowerCase() in STATE_COLORS) ? status : undefined;
    const caption = [str('unit'), shown].filter(Boolean).join(' · ');
    return {
      node,
      mode: 'column',
      pad: node.padding ?? (insideCard ? ZERO : PLAIN),
      gap: node.gap ?? 4,
      columns: 1,
      metric: {
        label: str('label') ?? str('text'),
        value: str('value') ?? '—',
        caption: caption || undefined,
      },
      children: [],
    };
  }
  if (!isContainer(node.kind))
    return { node, pad: ZERO, gap: 0, columns: 1, spec: leafSpec(node, defaults), children: [] };
  const card = node.kind === 'card';
  const mode: Mode =
    node.kind === 'grid' || (card && node.columns)
      ? 'grid'
      : node.kind === 'row' || (card && node.direction === 'row')
        ? 'row'
        : 'column';
  const titled = card && Boolean(optString(node.props, 'title', 200));
  return {
    node,
    mode,
    pad: node.padding ?? (card ? (titled ? TITLED : PLAIN) : ZERO),
    gap: node.gap ?? (card ? CARD_GAP : GAP),
    columns: mode === 'grid' ? (node.columns ?? (Math.min(node.children.length, 3) || 1)) : 1,
    children: node.children.map((child) => prepare(child, defaults, card || insideCard)),
  };
}

const fixed = (value: unknown) => (typeof value === 'number' ? value : undefined);
const metricHeights = (m: NonNullable<Measured['metric']>) =>
  [m.label ? 16 : 0, 36, m.caption ? 18 : 0].filter(Boolean);

/** Width the item wants in a column; undefined = all it is given. */
function naturalWidth(item: Measured): number | undefined {
  const spec = fixed(item.node.width);
  if (spec) return spec;
  if (item.node.width === 'fill') return undefined;
  return item.spec && keepsNaturalWidth(item.spec) ? item.spec.width : undefined;
}

/** Natural height of an item laid out at `width`. */
function measure(item: Measured, width: number): number {
  const own = fixed(item.node.height);
  if (own) return own;
  const { pad, gap } = item;
  if (item.metric) {
    const parts = metricHeights(item.metric);
    return pad.top + pad.bottom + parts.reduce((a, b) => a + b, 0) + gap * (parts.length - 1);
  }
  if (item.spec) return item.spec.height;
  const inner = width - pad.left - pad.right;
  const kids = item.children;
  if (!kids.length) return pad.top + pad.bottom + 40;
  if (item.mode === 'column') {
    const sum = kids.reduce(
      (total, kid) => total + measure(kid, Math.min(naturalWidth(kid) ?? inner, inner)),
      0,
    );
    return pad.top + pad.bottom + sum + gap * (kids.length - 1);
  }
  if (item.mode === 'row') {
    const widths = rowWidths(item, inner);
    return pad.top + pad.bottom + Math.max(...kids.map((kid, i) => measure(kid, widths[i])));
  }
  const rows = gridRows(item, inner);
  return (
    pad.top + pad.bottom + rows.reduce((a, row) => a + row.height, 0) + gap * (rows.length - 1)
  );
}

function rowWidths(item: Measured, inner: number): number[] {
  const kids = item.children;
  const free = inner - item.gap * (kids.length - 1);
  const natural = kids.map((kid) => naturalWidth(kid));
  const used = natural.reduce<number>((a, w) => a + (w ?? 0), 0);
  const growing = kids.filter((_, i) => natural[i] === undefined);
  const weight = growing.reduce((a, kid) => a + (kid.node.grow || 1), 0);
  const spare = free - used;
  if (spare < (growing.length ? growing.length * 40 : 0))
    throw new BadRequestException(
      `${item.node.path}: row too narrow (${Math.round(inner)}px for ${Math.round(used)}px of fixed items plus ${growing.length} filling ones). Use fewer items, smaller widths or a grid.`,
    );
  return kids.map((kid, i) => natural[i] ?? (spare * (kid.node.grow || 1)) / weight);
}

interface GridCell {
  item: Measured;
  column: number;
  span: number;
}
function gridRows(item: Measured, inner: number) {
  const n = item.columns;
  const track = (inner - item.gap * (n - 1)) / n;
  const rows: { cells: GridCell[]; height: number }[] = [];
  let row: GridCell[] = [];
  let column = 0;
  for (const kid of item.children) {
    const span = Math.min(kid.node.span, n);
    if (column + span > n) {
      rows.push({ cells: row, height: 0 });
      row = [];
      column = 0;
    }
    row.push({ item: kid, column, span });
    column += span;
  }
  if (row.length) rows.push({ cells: row, height: 0 });
  const cellWidth = (span: number) => track * span + item.gap * (span - 1);
  for (const entry of rows)
    entry.height = Math.max(...entry.cells.map((cell) => measure(cell.item, cellWidth(cell.span))));
  return rows.map((entry) => ({ ...entry, track, cellWidth }));
}

class Emitter {
  out: CompiledLayout = { widgets: [], binds: [], series: [], links: [], contentHeight: 0 };
  constructor(private readonly names: Set<string>) {}

  name(base: string) {
    const clean = base.replace(/\s+/g, ' ').trim().slice(0, 180) || 'Widget';
    let name = clean;
    for (let n = 2; this.names.has(name.toLowerCase()); n += 1) name = `${clean} ${n}`;
    this.names.add(name.toLowerCase());
    return name;
  }

  widget(type: string, name: string, rect: Rect, config: ToolArgs, parent?: string) {
    const normalized = normalizeWidgetConfig(type, config);
    if (normalized.warnings?.length)
      throw new BadRequestException(`${name}: ${normalized.warnings.join(' ')}`);
    const widget: ScreenDesignWidgetDto = {
      id: randomUUID(),
      type,
      name: this.name(name),
      parentWidgetId: parent ?? null,
      position: {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.max(1, Math.round(rect.width)),
        height: Math.max(1, Math.round(rect.height)),
        rotation: 0,
      },
      config: normalized.config,
      visible: true,
      locked: false,
      bindings: [],
      actions: [],
    };
    this.out.widgets.push(widget);
    return widget.id!;
  }
}

function label(node: LayoutNode, fallback: string) {
  if (node.name) return node.name;
  const props = node.props;
  for (const key of ['title', 'label', 'text', 'widget', 'symbol'])
    if (typeof props[key] === 'string' && (props[key] as string).trim())
      return `${fallback}: ${(props[key] as string).trim()}`;
  return node.tags.length ? `${fallback}: ${node.tags.join(', ')}` : fallback;
}

const LAYOUT_ITEM = (width: boolean, height: boolean, span = 1) => {
  const item: ToolArgs = {};
  if (width) item.width = 'fill';
  if (height) item.height = 'fill';
  if (span > 1) item.columnSpan = span;
  return Object.keys(item).length ? { layoutItem: item } : {};
};

function emit(
  e: Emitter,
  item: Measured,
  rect: Rect,
  parent: string | undefined,
  fill: { width: boolean; height: boolean; span?: number },
) {
  const node = item.node;
  const layoutItem = parent ? LAYOUT_ITEM(fill.width, fill.height, fill.span) : {};
  if (item.spec) {
    const id = e.widget(item.spec.type, label(node, node.kind), rect, { ...item.spec.config, ...layoutItem }, parent);
    if (item.spec.series && node.tags.length) e.out.series.push({ widgetId: id, tags: node.tags });
    else if (item.spec.bind && node.tags.length)
      e.out.binds.push({
        widgetId: id,
        property: item.spec.bind,
        tag: node.tags[0],
        unit: node.kind === 'value' && typeof node.props.unit === 'string' ? node.props.unit : undefined,
      });
    if (node.screen && (node.kind === 'button' || node.kind === 'nav'))
      e.out.links.push({ widgetId: id, screen: node.screen });
    return;
  }
  const { pad, gap } = item;
  const card = node.kind === 'card' || (node.kind === 'metric' && pad.top > 0);
  const title = node.kind === 'card' ? optString(node.props, 'title', 200) : undefined;
  const icon = optString(node.props, 'icon', 80);
  const inner = {
    x: rect.x + pad.left,
    y: rect.y + pad.top,
    width: rect.width - pad.left - pad.right,
    height: rect.height - pad.top - pad.bottom,
  };
  const autoLayout: ToolArgs =
    item.mode === 'grid'
      ? { mode: 'grid', columns: Array<string>(item.columns).fill('1fr'), gap, padding: pad }
      : {
          mode: 'flex',
          direction: item.mode,
          gap,
          padding: pad,
          align: item.mode === 'row' ? 'center' : 'start',
          ...(node.justify ? { justify: node.justify } : {}),
        };
  const panelId = e.widget(
    'PANEL',
    label(node, node.kind === 'metric' ? 'KPI' : node.kind === 'card' ? 'Card' : node.kind),
    rect,
    {
      ...(card ? {} : { background: 'transparent', borderWidth: 0 }),
      ...(title ? { title, ...(icon ? { titleIcon: icon } : {}) } : {}),
      autoLayout,
      ...layoutItem,
    },
    parent,
  );
  if (item.metric) {
    const m = item.metric;
    let y = inner.y;
    const add = (text: string, height: number, config: ToolArgs, bind?: boolean) => {
      const id = e.widget('TEXT', `${label(node, 'KPI')} ${bind ? 'value' : text}`, { ...inner, y, height }, {
        text,
        align: 'left',
        ...config,
        layoutItem: { width: 'fill' },
      }, panelId);
      y += height + gap;
      if (bind && node.tags.length)
        e.out.binds.push({ widgetId: id, property: 'text', tag: node.tags[0] });
    };
    if (m.label) add(m.label.toUpperCase(), 16, { fontSize: 12, fontWeight: 600, letterSpacing: 0.4 });
    add(m.value, 36, { fontSize: 28, fontWeight: 600 }, true);
    if (m.caption) add(m.caption, 18, { fontSize: 13 });
    return;
  }
  layoutChildren(e, item, inner, panelId);
}

function layoutChildren(e: Emitter, item: Measured, inner: Rect, panelId: string) {
  const kids = item.children;
  const gap = item.gap;
  if (item.mode === 'column') {
    const widths = kids.map((kid) => Math.min(naturalWidth(kid) ?? inner.width, inner.width));
    const heights = kids.map((kid, i) => measure(kid, widths[i]));
    const used = heights.reduce((a, b) => a + b, 0) + gap * Math.max(kids.length - 1, 0);
    const fillers = kids.filter((kid) => kid.node.height === 'fill');
    const spare = inner.height - used;
    if (spare < -0.5)
      throw new BadRequestException(
        `${item.node.path}: content is ${Math.round(used)}px tall but only ${Math.round(inner.height)}px fit. Remove items, use rows/grids, or lower heights.`,
      );
    let y = inner.y;
    kids.forEach((kid, i) => {
      const grows = kid.node.height === 'fill' && fillers.length > 0;
      const height = heights[i] + (grows ? spare / fillers.length : 0);
      emit(e, kid, { x: inner.x, y, width: widths[i], height }, panelId, {
        width: widths[i] === inner.width && naturalWidth(kid) === undefined,
        height: grows,
      });
      y += height + gap;
    });
    return;
  }
  if (item.mode === 'row') {
    const widths = rowWidths(item, inner.width);
    let x = inner.x;
    kids.forEach((kid, i) => {
      const stretch = !kid.spec || kid.node.height === 'fill';
      const natural = measure(kid, widths[i]);
      if (natural > inner.height + 0.5)
        throw new BadRequestException(
          `${kid.node.path}: ${Math.round(natural)}px tall in a ${Math.round(inner.height)}px row.`,
        );
      const height = stretch ? inner.height : natural;
      const y = inner.y + (inner.height - height) / 2;
      emit(e, kid, { x, y, width: widths[i], height }, panelId, {
        width: naturalWidth(kid) === undefined,
        height: stretch,
      });
      x += widths[i] + gap;
    });
    return;
  }
  const rows = gridRows(item, inner.width);
  let y = inner.y;
  for (const row of rows) {
    for (const cell of row.cells)
      emit(
        e,
        cell.item,
        { x: inner.x + cell.column * (row.track + gap), y, width: row.cellWidth(cell.span), height: row.height },
        panelId,
        { width: true, height: true, span: cell.span },
      );
    y += row.height + gap;
  }
}

/**
 * Widgets for `root` inside `region`. The root takes the whole region width;
 * its height is the region height unless the root says height "auto" (then
 * its content height). Errors name the node that does not fit.
 */
export function compileLayout(
  root: LayoutNode,
  region: Rect,
  options: {
    parentId?: string;
    names: Set<string>;
    defaults: (type: string) => { width: number; height: number } | undefined;
  },
): CompiledLayout {
  const item = prepare(root, options.defaults, false);
  const width = Math.min(fixed(root.width) ?? region.width, region.width);
  const natural = measure(item, width);
  const height = root.height === 'auto' || item.spec ? natural : (fixed(root.height) ?? region.height);
  if (natural > region.height + 0.5 || height > region.height + 0.5)
    throw new BadRequestException(
      `Layout is ${Math.round(Math.max(natural, height))}px tall but the region is ${Math.round(region.height)}px. Remove or shrink items, or put cards side by side in rows/grids.`,
    );
  const e = new Emitter(options.names);
  emit(e, item, { x: region.x, y: region.y, width, height }, options.parentId, {
    width: Boolean(options.parentId),
    height: false,
  });
  e.out.contentHeight = Math.round(natural);
  return e.out;
}
