import { BadRequestException } from '@nestjs/common';
import { asArgs, optNumber, optString, type ToolArgs } from './tool-args';

/**
 * Layout tree the model writes for `build_layout`: containers (column, row,
 * grid, card) and content kinds; the compiler in layout-tree.ts turns it into
 * sized native widgets with auto layout. Only shape is checked here.
 */

export const CONTAINER_KINDS = ['column', 'row', 'grid', 'card'] as const;
export const LEAF_KINDS = [
  'title',
  'text',
  'label',
  'value',
  'metric',
  'status',
  'button',
  'nav',
  'trend',
  'chart',
  'gauge',
  'level',
  'table',
  'alarms',
  'datetime',
  'language',
  'image',
  'symbol',
  'divider',
  'widget',
] as const;
export type ContainerKind = (typeof CONTAINER_KINDS)[number];
export type LeafKind = (typeof LEAF_KINDS)[number];
export type NodeKind = ContainerKind | LeafKind;
export type SizeSpec = number | 'fill' | 'auto';
export type Padding = { top: number; right: number; bottom: number; left: number };

export interface LayoutNode {
  kind: NodeKind;
  path: string;
  name?: string;
  children: LayoutNode[];
  width?: SizeSpec;
  height?: SizeSpec;
  grow: number;
  span: number;
  gap?: number;
  padding?: Padding;
  columns?: number;
  /** Rows/columns of a card: column by default. */
  direction?: 'row' | 'column';
  justify?: 'start' | 'center' | 'end' | 'between';
  tags: string[];
  screen?: string;
  /** Content keys (text, label, value, unit, icon, ...). */
  props: ToolArgs;
}

const MAX_NODES = 150;
const MAX_DEPTH = 8;
const KINDS = new Set<string>([...CONTAINER_KINDS, ...LEAF_KINDS]);
/** Kind names models use for the documented ones. */
const KIND_ALIASES: Record<string, NodeKind> = {
  col: 'column',
  stack: 'column',
  vstack: 'column',
  hstack: 'row',
  panel: 'card',
  section: 'card',
  heading: 'title',
  h1: 'title',
  kpi: 'metric',
  stat: 'metric',
  number: 'value',
  badge: 'status',
  pill: 'status',
  link: 'nav',
  navigation: 'nav',
  menu_item: 'nav',
  line_chart: 'trend',
  realtime_trend: 'trend',
  progress: 'level',
  tag_table: 'table',
  alarm_list: 'alarms',
  clock: 'datetime',
  icon: 'symbol',
  separator: 'divider',
};

export function isContainer(kind: NodeKind): kind is ContainerKind {
  return (CONTAINER_KINDS as readonly string[]).includes(kind);
}

function sizeSpec(raw: ToolArgs, key: string, path: string) {
  const value = raw[key];
  if (value === undefined || value === null) return undefined;
  if (value === 'fill' || value === 'auto') return value;
  if (typeof value === 'number' && Number.isFinite(value) && value > 0)
    return Math.round(value);
  throw new BadRequestException(
    `${path}.${key}: a number of px, "fill" or "auto".`,
  );
}

function padding(raw: ToolArgs, path: string): Padding | undefined {
  const value = raw.padding;
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'number' && value >= 0 && value <= 200)
    return { top: value, right: value, bottom: value, left: value };
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const part = (key: string) =>
      optNumber(value as ToolArgs, key, { min: 0, max: 200 }) ?? 0;
    return {
      top: part('top'),
      right: part('right'),
      bottom: part('bottom'),
      left: part('left'),
    };
  }
  throw new BadRequestException(`${path}.padding: number or {top,right,bottom,left}.`);
}

function tagList(raw: ToolArgs, path: string): string[] {
  const list = raw.tags ?? (raw.tag === undefined ? [] : [raw.tag]);
  if (!Array.isArray(list) || list.some((tag) => typeof tag !== 'string' || !tag.trim()))
    throw new BadRequestException(`${path}.tags: tag names.`);
  if (list.length > 12)
    throw new BadRequestException(`${path}.tags: at most 12.`);
  return (list as string[]).map((tag) => tag.trim());
}

/** Validated tree; errors name the node path (root.children[2]...). */
export function parseLayoutTree(value: unknown): LayoutNode {
  let count = 0;
  const visit = (input: unknown, path: string, depth: number): LayoutNode => {
    if (++count > MAX_NODES)
      throw new BadRequestException(
        `Layout has more than ${MAX_NODES} nodes: split it into several build_layout calls.`,
      );
    if (depth > MAX_DEPTH)
      throw new BadRequestException(`${path}: nesting deeper than ${MAX_DEPTH}.`);
    const raw = asArgs(input);
    const given = String(raw.kind ?? raw.type ?? '')
      .trim()
      .toLowerCase();
    const kind = (KIND_ALIASES[given] ?? given) as NodeKind;
    if (!KINDS.has(kind))
      throw new BadRequestException(
        `${path}.kind "${given}" unknown. Kinds: ${[...CONTAINER_KINDS, ...LEAF_KINDS].join(', ')}.`,
      );
    const children = raw.children ?? [];
    if (!Array.isArray(children))
      throw new BadRequestException(`${path}.children must be an array.`);
    if (!isContainer(kind) && children.length)
      throw new BadRequestException(`${path}: ${kind} has no children.`);
    const columns = optNumber(raw, 'columns', { min: 1, max: 12 });
    const direction = raw.direction ?? raw.layout;
    const justify = raw.justify;
    if (justify !== undefined && !['start', 'center', 'end', 'between'].includes(String(justify)))
      throw new BadRequestException(`${path}.justify: start|center|end|between.`);
    return {
      kind,
      path,
      name: optString(raw, 'name', 160),
      children: isContainer(kind)
        ? children.map((child, index) =>
            visit(child, `${path}.children[${index}]`, depth + 1),
          )
        : [],
      width: sizeSpec(raw, 'width', path),
      height: sizeSpec(raw, 'height', path),
      grow: optNumber(raw, 'grow', { min: 0, max: 12 }) ?? 1,
      span: Math.round(optNumber(raw, 'span', { min: 1, max: 12 }) ?? 1),
      gap: optNumber(raw, 'gap', { min: 0, max: 120 }),
      padding: padding(raw, path),
      columns: columns === undefined ? undefined : Math.round(columns),
      direction:
        direction === 'row'
          ? 'row'
          : direction === 'column'
            ? 'column'
            : undefined,
      justify: justify as LayoutNode['justify'],
      tags: tagList(raw, path),
      screen: optString(raw, 'screen', 200) ?? optString(raw, 'targetScreen', 200),
      props: raw,
    };
  };
  return visit(value, 'root', 0);
}
