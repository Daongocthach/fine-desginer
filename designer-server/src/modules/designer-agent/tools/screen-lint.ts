import { migrateRetiredEquipment } from '../../../hmi-core/retired-equipment';
import type { SaveScreenDesignDto } from '../../screens/dto/save-screen-design.dto';

/**
 * Rule-based review of a screen document: layout and layer problems, misuse
 * of alarm colors, missing units and unbound equipment. The score gives "make it
 * better" requests a measurable target.
 */

export type LintSeverity = 'error' | 'warning' | 'info';

export interface LintIssue {
  rule: string;
  severity: LintSeverity;
  message: string;
  widgetIds: string[];
}

export interface LintReport {
  score: number;
  counts: Record<LintSeverity, number>;
  issues: LintIssue[];
}

/** Widgets drawn as backgrounds or frames; overlapping them is intended. */
export const CONTAINER_TYPES = new Set([
  'PANEL',
  'GROUP',
  'RECTANGLE',
  'ELLIPSE',
  'TRIANGLE',
  'IMAGE',
  'HMI_CONTAINER',
  'HMI_COMPONENT',
  'FRAME',
  'CONTAINER',
  'LINE',
  'POPUP',
]);

/** Containers that group their content as children (layers). */
const FRAME_TYPES = new Set(['PANEL', 'GROUP', 'FRAME', 'CONTAINER']);
/** Share of a widget's area on a frame that makes it the frame's content. */
const LAYER_COVER = 0.8;
/** Loose screen-level widgets from which a screen counts as flat. */
const FLAT_ROOT_LIMIT = 6;

/** Widgets that only make sense with live data. */
export const DATA_TYPES = new Set([
  'NUMERIC_VALUE',
  'PROGRESS_BAR',
  'REALTIME_TREND',
]);

const UNIT_TYPES = new Set(['NUMERIC_VALUE']);
const DECORATIVE_TYPES = new Set([
  'TEXT',
  'RECTANGLE',
  'PANEL',
  'ELLIPSE',
  'ICON',
]);
const ALARM_RED = /^#(ef4444|dc2626|b91c1c|f87171|f00|ff0000|e11d48)/i;
const COLOR_KEYS = ['color', 'fill', 'background', 'titleColor', 'textColor'];

interface Box {
  id: string;
  name: string;
  type: string;
  parent: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
}

function box(widget: SaveScreenDesignDto['widgets'][number]): Box {
  const position = widget.position ?? {};
  return {
    id: widget.id ?? widget.name,
    name: widget.name,
    type: widget.type.trim().toUpperCase(),
    parent: widget.parentWidgetId ?? null,
    x: Number(position.x ?? 0),
    y: Number(position.y ?? 0),
    width: Number(position.width ?? 0),
    height: Number(position.height ?? 0),
  };
}

function overlapArea(left: Box, right: Box) {
  const width =
    Math.min(left.x + left.width, right.x + right.width) -
    Math.max(left.x, right.x);
  const height =
    Math.min(left.y + left.height, right.y + right.height) -
    Math.max(left.y, right.y);
  return width > 0 && height > 0 ? width * height : 0;
}

export function lintScreen(
  document: SaveScreenDesignDto,
  screen: { width: number; height: number },
): LintReport {
  const issues: LintIssue[] = [];
  const widgets = document.widgets
    .map(migrateRetiredEquipment)
    .filter((widget) => widget.visible !== false);
  const boxes = widgets.map(box);

  const outside = boxes.filter(
    (item) =>
      !item.parent &&
      (item.x < 0 ||
        item.y < 0 ||
        item.x + item.width > screen.width ||
        item.y + item.height > screen.height),
  );
  for (const item of outside)
    issues.push({
      rule: 'out-of-bounds',
      severity: 'error',
      message: `"${item.name}" tràn ra ngoài màn hình ${screen.width}×${screen.height}.`,
      widgetIds: [item.id],
    });

  const solid = boxes.filter((item) => !CONTAINER_TYPES.has(item.type));
  for (let i = 0; i < solid.length; i += 1)
    for (let j = i + 1; j < solid.length; j += 1) {
      const left = solid[i];
      const right = solid[j];
      if (left.parent !== right.parent) continue;
      const area = overlapArea(left, right);
      const smaller = Math.min(
        left.width * left.height,
        right.width * right.height,
      );
      if (smaller > 0 && area / smaller > 0.2)
        issues.push({
          rule: 'overlap',
          severity: 'warning',
          message: `"${left.name}" chồng lên "${right.name}".`,
          widgetIds: [left.id, right.id],
        });
    }

  // Layers: content drawn on a card must be the card's child, so it moves,
  // hides and lays out with it.
  const byId = new Map(boxes.map((item) => [item.id, item]));
  const isAncestor = (ancestor: Box, item: Box) => {
    const seen = new Set<string>();
    for (
      let current = item.parent ? byId.get(item.parent) : undefined;
      current && !seen.has(current.id);
      current = current.parent ? byId.get(current.parent) : undefined
    ) {
      if (current.id === ancestor.id) return true;
      seen.add(current.id);
    }
    return false;
  };
  const frames = boxes.filter(
    (item) => FRAME_TYPES.has(item.type) && item.width > 0 && item.height > 0,
  );
  const strays = new Map<Box, Box[]>();
  for (const item of boxes) {
    const area = item.width * item.height;
    if (item.type === 'POPUP' || area <= 0) continue;
    // The smallest frame it sits on: the card rather than the region around it.
    const frame = frames
      .filter(
        (candidate) =>
          candidate !== item &&
          candidate.width * candidate.height > area &&
          overlapArea(candidate, item) / area >= LAYER_COVER &&
          !isAncestor(candidate, item) &&
          !isAncestor(item, candidate),
      )
      .sort((a, b) => a.width * a.height - b.width * b.height)[0];
    if (frame) strays.set(frame, [...(strays.get(frame) ?? []), item]);
  }
  for (const [frame, items] of strays)
    issues.push({
      rule: 'not-in-container',
      severity: 'warning',
      message: `${items.length} widget nằm trên "${frame.name}" nhưng không phải con của nó (${items
        .slice(0, 5)
        .map((item) => `"${item.name}"`)
        .join(
          ', ',
        )}${items.length > 5 ? ', …' : ''}). Đặt parentWidgetId = "${frame.name}".`,
      widgetIds: [frame.id, ...items.map((item) => item.id)],
    });

  const loose = boxes.filter(
    (item) =>
      !item.parent && !FRAME_TYPES.has(item.type) && item.type !== 'POPUP',
  );
  if (loose.length >= FLAT_ROOT_LIMIT)
    issues.push({
      rule: 'flat-root',
      severity: 'warning',
      message: `${loose.length} widget nằm rời ở cấp màn hình. Gom vào vùng/thẻ (PANEL/GROUP, ưu tiên autoLayout).`,
      widgetIds: loose.map((item) => item.id),
    });

  const offGrid = boxes.filter((item) => item.x % 4 !== 0 || item.y % 4 !== 0);
  if (offGrid.length)
    issues.push({
      rule: 'grid',
      severity: 'info',
      message: `${offGrid.length} widget không thẳng lưới 4/8px.`,
      widgetIds: offGrid.map((item) => item.id),
    });

  widgets.forEach((source, index) => {
    const widget = migrateRetiredEquipment(source);
    const item = boxes[index];
    const config = (widget.config ?? {}) as Record<string, unknown>;
    const bindings = widget.bindings ?? [];
    if (
      UNIT_TYPES.has(item.type) &&
      bindings.length &&
      !String(config.unit ?? '').trim()
    )
      issues.push({
        rule: 'missing-unit',
        severity: 'warning',
        message: `"${item.name}" hiển thị số nhưng thiếu đơn vị.`,
        widgetIds: [item.id],
      });
    if (
      (DATA_TYPES.has(item.type) ||
        (item.type === 'ICON' &&
          (config.iconStatusEnabled === true ||
            typeof config.iconLevelProperty === 'string'))) &&
      !bindings.length
    )
      issues.push({
        rule: 'unbound',
        severity: 'info',
        message: `"${item.name}" chưa gắn tag.`,
        widgetIds: [item.id],
      });
    if (DECORATIVE_TYPES.has(item.type)) {
      const red = COLOR_KEYS.find(
        (key) => typeof config[key] === 'string' && ALARM_RED.test(config[key]),
      );
      if (red && !bindings.length)
        issues.push({
          rule: 'alarm-color',
          severity: 'warning',
          message: `"${item.name}" dùng màu đỏ cảnh báo để trang trí.`,
          widgetIds: [item.id],
        });
    }
    const fontSize = Number(config.fontSize);
    if (Number.isFinite(fontSize) && fontSize > 0 && fontSize < 11)
      issues.push({
        rule: 'small-font',
        severity: 'warning',
        message: `"${item.name}" có cỡ chữ ${fontSize}px, khó đọc.`,
        widgetIds: [item.id],
      });
    for (const action of widget.actions ?? []) {
      const name = String(action.action ?? action.type ?? '').toUpperCase();
      const actionConfig = (action.config ?? {}) as Record<string, unknown>;
      if (
        name === 'WRITE_TAG' &&
        actionConfig.confirm !== true &&
        !actionConfig.confirmMessage
      )
        issues.push({
          rule: 'write-confirm',
          severity: 'warning',
          message: `"${item.name}" ghi tag mà không hỏi xác nhận.`,
          widgetIds: [item.id],
        });
    }
  });

  const names = new Map<string, string[]>();
  for (const item of boxes) {
    const key = item.name.trim().toLowerCase();
    names.set(key, [...(names.get(key) ?? []), item.id]);
  }
  for (const [name, ids] of names)
    if (
      ids.length > 1 &&
      DATA_TYPES.has(boxes.find((item) => item.id === ids[0])!.type)
    )
      issues.push({
        rule: 'duplicate-name',
        severity: 'info',
        message: `${ids.length} widget cùng tên "${name}".`,
        widgetIds: ids,
      });

  const counts = { error: 0, warning: 0, info: 0 };
  for (const issue of issues) counts[issue.severity] += 1;
  const score = Math.max(
    0,
    100 - counts.error * 10 - counts.warning * 3 - Math.min(counts.info, 10),
  );
  return { score, counts, issues };
}
