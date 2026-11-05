import { migrateRetiredEquipment } from '../../../hmi-core/retired-equipment';
import type { SaveScreenDesignDto } from '../../screens/dto/save-screen-design.dto';
import { scadaSymbol } from './scada-library';
import { normalizeText } from './tag-roles';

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
  options: { bindings?: boolean } = {},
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
      options.bindings !== false &&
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
    if (item.type === 'TEXT') {
      const text = String(config.text ?? config.label ?? '');
      const size = Number(config.fontSize ?? 16);
      const lineHeight = Number(config.lineHeight ?? 1.2);
      const lines =
        config.wrap !== false && config.shrinkToFit !== true
          ? Math.floor(item.height / (size * lineHeight))
          : 1;
      if (
        size > 0 &&
        lineHeight > 0 &&
        item.width > 0 &&
        text.length * size * 0.55 > item.width * lines
      )
        issues.push({
          rule: 'text-overflow',
          severity: 'warning',
          message: `"${item.name}" có chữ có thể tràn khung. Tăng kích thước khung hoặc bật wrap.`,
          widgetIds: [item.id],
        });
    }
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
    if (ids.length > 1)
      issues.push({
        rule: 'duplicate-name',
        severity: 'info',
        message: `${ids.length} widget cùng tên "${name}".`,
        widgetIds: ids,
      });

  issues.push(
    ...missingPipes(widgets),
    ...widgetChoice(widgets),
    ...emptyModels(widgets),
  );

  const counts = { error: 0, warning: 0, info: 0 };
  for (const issue of issues) counts[issue.severity] += 1;
  const score = Math.max(
    0,
    100 - counts.error * 10 - counts.warning * 3 - Math.min(counts.info, 10),
  );
  return { score, counts, issues };
}

type LintWidget = SaveScreenDesignDto['widgets'][number];

/** Library category of the SCADA symbol an ICON shows. */
function symbolCategory(widget: LintWidget): string | undefined {
  const config = widget.config ?? {};
  if (widget.type.toUpperCase() !== 'ICON') return undefined;
  if (config.iconSet === 'pipe') return 'pipes';
  if (config.iconSet !== 'scada') return undefined;
  return typeof config.symbol === 'string'
    ? scadaSymbol(config.symbol)?.[2]
    : undefined;
}

const EQUIPMENT_CATEGORIES = new Set(['pumps', 'motors', 'valves', 'tanks']);

/**
 * A process diagram (two or more equipment symbols under one parent, or its
 * sub-groups) needs pipe symbols between them; models leave them out or
 * draw them with rectangles.
 */
function missingPipes(widgets: LintWidget[]): LintIssue[] {
  const byId = new Map(widgets.map((widget) => [widget.id, widget]));
  // The diagram an item belongs to: its parent, or the parent's parent when
  // the parent is a small group around one machine.
  const diagramOf = (widget: LintWidget) => {
    const parent = widget.parentWidgetId
      ? byId.get(widget.parentWidgetId)
      : undefined;
    const grand = parent?.parentWidgetId
      ? byId.get(parent.parentWidgetId)
      : undefined;
    return (grand ?? parent)?.id ?? null;
  };
  const diagrams = new Map<
    string | null,
    { equipment: string[]; pipes: number }
  >();
  for (const widget of widgets) {
    const category = symbolCategory(widget);
    if (!category) continue;
    for (const key of new Set([
      widget.parentWidgetId ?? null,
      diagramOf(widget),
    ])) {
      const entry = diagrams.get(key) ?? { equipment: [], pipes: 0 };
      if (category === 'pipes') entry.pipes += 1;
      else if (EQUIPMENT_CATEGORIES.has(category))
        entry.equipment.push(widget.id!);
      diagrams.set(key, entry);
    }
  }
  const issues: LintIssue[] = [];
  const reported = new Set<string>();
  for (const [key, entry] of diagrams) {
    if (entry.equipment.length < 2 || entry.pipes > 0) continue;
    if (entry.equipment.every((id) => reported.has(id))) continue;
    for (const id of entry.equipment) reported.add(id);
    const name = key ? byId.get(key)?.name : 'màn hình';
    issues.push({
      rule: 'missing-pipes',
      severity: 'warning',
      message: `Sơ đồ "${name}" có ${entry.equipment.length} thiết bị SCADA nhưng không có đường ống: nối chúng bằng ống ICON {"iconSet":"pipe","pipeShape":"lr"|"tb"|"rb"|"lb"|"lt"|"rt"|"lrb"|"lrt"|"tbr"|"tbl"|"lrtb"}, không dùng RECTANGLE.`,
      widgetIds: entry.equipment,
    });
  }
  // Pipes drawn as rectangles.
  const fakePipes = widgets.filter(
    (widget) =>
      widget.type.toUpperCase() === 'RECTANGLE' &&
      /\b(ong|pipe)\b/.test(normalizeText(widget.name)),
  );
  if (fakePipes.length)
    issues.push({
      rule: 'missing-pipes',
      severity: 'warning',
      message: `${fakePipes.length} đường ống vẽ bằng RECTANGLE: đổi thành ICON {"iconSet":"pipe","pipeShape":"lr"|"tb"}.`,
      widgetIds: fakePipes.map((widget) => widget.id!),
    });
  return issues;
}

const ALARM_WORDS = /\b(canh bao|alarms?|alert)\b/;
const EVENT_WORDS = /\b(nhat ky|su kien|events?|log)\b/;
const TREND_WORDS = /\b(xu huong|trends?|bieu do theo thoi gian)\b/;

/** Widget types that do not fit what the widget's name or card says it shows. */
function widgetChoice(widgets: LintWidget[]): LintIssue[] {
  const byId = new Map(widgets.map((widget) => [widget.id, widget]));
  const issues: LintIssue[] = [];
  for (const widget of widgets) {
    const type = widget.type.toUpperCase();
    const config = widget.config ?? {};
    const parent = widget.parentWidgetId
      ? byId.get(widget.parentWidgetId)
      : undefined;
    const text = normalizeText(
      [widget.name, config.title, parent?.name, parent?.config?.title]
        .filter((item) => typeof item === 'string')
        .join(' '),
    );
    let fix: string | undefined;
    if (type === 'DATA_TABLE' && !(config.dataConnectionId && config.dataQuery))
      fix = EVENT_WORDS.test(text)
        ? 'ALARM_INFO'
        : ALARM_WORDS.test(text)
          ? 'ALARM_INFO'
          : 'TAG_TABLE (giá trị tag); DATA_TABLE cần kết nối database và câu SQL do người dùng cấu hình';
    else if (
      ['TAG_TABLE', 'CHART'].includes(type) &&
      ALARM_WORDS.test(text) &&
      !EVENT_WORDS.test(text)
    )
      fix = 'ALARM_INFO';
    else if (type === 'TAG_TABLE' && EVENT_WORDS.test(text)) fix = 'ALARM_INFO';
    else if (
      ['CHART', 'SCATTER_CHART', 'TAG_TABLE', 'DATA_TABLE'].includes(type) &&
      TREND_WORDS.test(text)
    )
      fix = 'REALTIME_TREND';
    if (fix)
      issues.push({
        rule: 'widget-choice',
        severity: 'warning',
        message: `"${widget.name}" là ${type} nhưng nên dùng ${fix}: remove_widgets rồi add_widgets đúng loại.`,
        widgetIds: [widget.id!],
      });
  }
  return issues;
}

/** 3D viewers with neither a model nor scene objects: an empty dark box. */
function emptyModels(widgets: LintWidget[]): LintIssue[] {
  return widgets
    .filter((widget) => {
      const config = widget.config ?? {};
      return (
        widget.type.toUpperCase() === 'MODEL_3D' &&
        !config.modelUrl &&
        !(Array.isArray(config.objects) && config.objects.length)
      );
    })
    .map((widget) => ({
      rule: 'empty-3d',
      severity: 'warning' as const,
      message: `"${widget.name}" là khung 3D trống (không model, không vật): dựng cảnh bằng layout_model_scene (từ ảnh layout, không cần model) hoặc gắn model đã upload; chỉ để trống khi người dùng muốn tự upload sau.`,
      widgetIds: [widget.id!],
    }));
}
