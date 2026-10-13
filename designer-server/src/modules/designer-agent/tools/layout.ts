/**
 * Deterministic arrangement of widget boxes: align, distribute, stack and
 * grid. Works on positions only, so callers decide what to do with the result.
 */

export interface LayoutBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export type LayoutMode =
  | 'align-left'
  | 'align-center'
  | 'align-right'
  | 'align-top'
  | 'align-middle'
  | 'align-bottom'
  | 'distribute-horizontal'
  | 'distribute-vertical'
  | 'row'
  | 'column'
  | 'grid'
  | 'snap';

export const LAYOUT_MODES: readonly LayoutMode[] = [
  'align-left',
  'align-center',
  'align-right',
  'align-top',
  'align-middle',
  'align-bottom',
  'distribute-horizontal',
  'distribute-vertical',
  'row',
  'column',
  'grid',
  'snap',
];

export interface LayoutOptions {
  gap?: number;
  columns?: number;
  /** Top-left corner of row/column/grid; defaults to the selection's corner. */
  origin?: { x: number; y: number };
  grid?: number;
}

const snapTo = (value: number, grid: number) => Math.round(value / grid) * grid;

export function arrange(
  boxes: readonly LayoutBox[],
  mode: LayoutMode,
  options: LayoutOptions = {},
): LayoutBox[] {
  if (!boxes.length) return [];
  const items = boxes.map((item) => ({ ...item }));
  const gap = options.gap ?? 16;
  const grid = options.grid ?? 8;
  const left = Math.min(...items.map((item) => item.x));
  const top = Math.min(...items.map((item) => item.y));
  const right = Math.max(...items.map((item) => item.x + item.width));
  const bottom = Math.max(...items.map((item) => item.y + item.height));
  const origin = options.origin ?? { x: left, y: top };

  switch (mode) {
    case 'align-left':
      items.forEach((item) => (item.x = left));
      break;
    case 'align-right':
      items.forEach((item) => (item.x = right - item.width));
      break;
    case 'align-center':
      items.forEach(
        (item) => (item.x = Math.round((left + right) / 2 - item.width / 2)),
      );
      break;
    case 'align-top':
      items.forEach((item) => (item.y = top));
      break;
    case 'align-bottom':
      items.forEach((item) => (item.y = bottom - item.height));
      break;
    case 'align-middle':
      items.forEach(
        (item) => (item.y = Math.round((top + bottom) / 2 - item.height / 2)),
      );
      break;
    case 'distribute-horizontal': {
      const sorted = [...items].sort((a, b) => a.x - b.x);
      const total = sorted.reduce((sum, item) => sum + item.width, 0);
      const space =
        sorted.length > 1 ? (right - left - total) / (sorted.length - 1) : 0;
      let x = left;
      for (const item of sorted) {
        item.x = Math.round(x);
        x += item.width + space;
      }
      break;
    }
    case 'distribute-vertical': {
      const sorted = [...items].sort((a, b) => a.y - b.y);
      const total = sorted.reduce((sum, item) => sum + item.height, 0);
      const space =
        sorted.length > 1 ? (bottom - top - total) / (sorted.length - 1) : 0;
      let y = top;
      for (const item of sorted) {
        item.y = Math.round(y);
        y += item.height + space;
      }
      break;
    }
    case 'row': {
      let x = origin.x;
      for (const item of [...items].sort((a, b) => a.x - b.x || a.y - b.y)) {
        item.x = x;
        item.y = origin.y;
        x += item.width + gap;
      }
      break;
    }
    case 'column': {
      let y = origin.y;
      for (const item of [...items].sort((a, b) => a.y - b.y || a.x - b.x)) {
        item.x = origin.x;
        item.y = y;
        y += item.height + gap;
      }
      break;
    }
    case 'grid': {
      const columns = Math.max(
        1,
        options.columns ?? Math.ceil(Math.sqrt(items.length)),
      );
      const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
      const cellWidth = Math.max(...sorted.map((item) => item.width));
      const rows: (typeof sorted)[] = [];
      sorted.forEach((item, index) => {
        (rows[Math.floor(index / columns)] ??= []).push(item);
      });
      let y = origin.y;
      for (const row of rows) {
        const rowHeight = Math.max(...row.map((item) => item.height));
        row.forEach((item, column) => {
          item.x = origin.x + column * (cellWidth + gap);
          item.y = y;
        });
        y += rowHeight + gap;
      }
      break;
    }
    case 'snap':
      items.forEach((item) => {
        item.x = snapTo(item.x, grid);
        item.y = snapTo(item.y, grid);
        item.width = Math.max(grid, snapTo(item.width, grid));
        item.height = Math.max(grid, snapTo(item.height, grid));
      });
      break;
  }
  return items;
}

/**
 * Top-left corner of the first free area of the given size, scanning the
 * screen row by row on an 8px grid; null when nothing fits.
 */
export function findFreeArea(
  occupied: readonly LayoutBox[],
  size: { width: number; height: number },
  screen: { width: number; height: number },
  margin = 24,
): { x: number; y: number } | null {
  const step = 8;
  for (let y = margin; y + size.height <= screen.height - margin; y += step)
    for (let x = margin; x + size.width <= screen.width - margin; x += step) {
      const hit = occupied.some(
        (item) =>
          x < item.x + item.width + 8 &&
          x + size.width + 8 > item.x &&
          y < item.y + item.height + 8 &&
          y + size.height + 8 > item.y,
      );
      if (!hit) return { x, y };
    }
  return null;
}
