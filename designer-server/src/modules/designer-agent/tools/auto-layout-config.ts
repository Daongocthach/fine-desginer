/** Types and config readers of the server auto layout engine (auto-layout.ts). */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export type Axis = 'width' | 'height';
export type Align = 'start' | 'center' | 'end' | 'stretch';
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
export interface Box extends Rect {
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
export function isRecord(value: unknown): value is Record<string, unknown> {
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
export function effectiveSizeMode(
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
export function clamp(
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
