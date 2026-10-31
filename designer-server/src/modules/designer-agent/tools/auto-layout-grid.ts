/** Grid layout of the server auto layout engine (auto-layout.ts): `fr`/`px` tracks. */
import {
  effectiveSizeMode,
  clamp,
  Box,
  Axis,
  AutoLayoutConfig,
  parseTrack,
  Rect,
  readLayoutItem,
} from './auto-layout-config';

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
export function gridLayout(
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
