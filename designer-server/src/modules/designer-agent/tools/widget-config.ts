/**
 * Config vocabulary of the catalog widgets, as the web renderers read it
 * (designer-web/src/features/widgets/components). The catalog schema only
 * lists bindable properties, so models guessed CSS-like keys
 * (backgroundColor, borderRadius, fontWeight "bold") that render nothing.
 */
import { SCADA_CATALOG_HINT } from './scada-symbols';

/** Frame keys every widget accepts (WidgetRenderer). */
const FRAME_KEYS = [
  'background',
  'borderColor',
  'borderWidth',
  'borderStyle',
  'radius',
  'opacity',
  'shadowSize',
];

const FONT_KEYS = ['fontSize', 'fontWeight', 'fontFamily', 'lineHeight'];

/** Main content keys per type, beyond FRAME_KEYS. */
export const WIDGET_CONFIG_KEYS: Record<string, string[]> = {
  HTML: ['htmlSource', 'htmlFileName', 'htmlTagRefs'],
  MODEL_3D: [
    'modelUrl',
    'modelName',
    'modelFormat',
    'upAxis',
    'showGrid',
    'allowOrbit',
    'autoRotate',
    'camera',
    'parts',
    'wireframe',
  ],
  PANEL: [
    'title',
    'titleIcon',
    'titleColor',
    'titleFontSize',
    'badge',
    'badgeColor',
    'headerExtra',
    'headerExtraIcon',
    'viewAll',
    'viewAllScreenId',
    'dividerColor',
  ],
  TEXT: ['text', 'color', 'align', 'verticalAlign', ...FONT_KEYS],
  BUTTON: [
    'text',
    'icon',
    'iconPosition',
    'variant',
    'textColor',
    'hoverBackground',
    'align',
    'fontSize',
  ],
  NAVIGATION_BUTTON: [
    'text',
    'icon',
    'targetScreenId',
    'active',
    'activeBackground',
    'activeTextColor',
    'textColor',
    'contentAlign',
    'fontSize',
    'fontWeight',
  ],
  NUMERIC_VALUE: [
    'layout',
    'label',
    'unit',
    'decimals',
    'format',
    'icon',
    'iconBackground',
    'iconColor',
    'trend',
    'trendColor',
    'trendBackground',
    'textColor',
    'labelColor',
    'sampleValue',
    'fontSize',
    'fontWeight',
  ],
  ICON: [
    'iconSet',
    'symbol',
    'color',
    'label',
    'unit',
    'iconShowValue',
    'pipeShape',
    'pipeDiameter',
    'pipeColor',
    'flowing',
    'flowColor',
    'gaugeStyle',
    'value',
    'min',
    'max',
  ],
  PROGRESS_BAR: [
    'value',
    'min',
    'max',
    'color',
    'trackColor',
    'showValue',
    'unit',
    'orientation',
  ],
  DATETIME: ['layout', 'dateFirst', 'textColor', 'dateColor', 'fontSize'],
  IMAGE: ['src', 'alt', 'objectFit'],
  REALTIME_TREND: [
    'historyMinutes',
    'historyNavigator',
    'unit',
    'min',
    'max',
    'showGrid',
    'gridColor',
    'textColor',
  ],
  ALARM_LIST: ['title', 'listKind', 'showHeader', 'columns'],
  ALARM_INFO: ['title', 'message', 'source', 'time', 'severity'],
  TAG_TABLE: [
    'title',
    'showTitle',
    'showColumnHeader',
    'showBorder',
    'striped',
    'headerBackground',
    'textColor',
    'titleColor',
    'dividerColor',
    'pageSize',
  ],
  CHART: [
    'chartType',
    'barMode',
    'orientation',
    'unit',
    'min',
    'max',
    'autoScale',
    'showGrid',
    'gridColor',
    'textColor',
    'color',
    'fontSize',
  ],
  AREA_CHART: [
    'areaMode',
    'historyMinutes',
    'historyNavigator',
    'unit',
    'min',
    'max',
    'autoScale',
    'showGrid',
    'gridColor',
    'textColor',
    'lineWidth',
    'showTooltip',
  ],
  PIE_CHART: ['unit'],
  DONUT_CHART: ['unit', 'donutHoleSize'],
  SCATTER_CHART: [
    'min',
    'max',
    'autoScale',
    'showGrid',
    'gridColor',
    'textColor',
    'showTooltip',
  ],
  SWITCH: [
    'label',
    'textOn',
    'textOff',
    'activeColor',
    'inactiveColor',
    'thumbColor',
    'textColor',
    'size',
  ],
  TOGGLE_BUTTON: [
    'label',
    'textOn',
    'textOff',
    'activeBackground',
    'activeTextColor',
    'textColor',
  ],
  SLIDER: ['label', 'min', 'max', 'step', 'color', 'textColor'],
  ROCKER_BUTTON: ['unit', 'step'],
  INPUT: [
    'inputType',
    'label',
    'placeholder',
    'unit',
    'min',
    'max',
    'decimals',
    'keypad',
    'textColor',
  ],
  SELECT: ['placeholder', 'options'],
  CHECKBOX: ['label', 'labelColor', 'checkedColor', 'options'],
  POPUP: ['title'],
  ELLIPSE: ['fill', 'stroke', 'strokeWidth'],
  TRIANGLE: ['fill', 'stroke', 'strokeWidth'],
  LINE: ['stroke', 'strokeWidth'],
  RECTANGLE: ['fill', 'stroke', 'strokeWidth'],
};
WIDGET_CONFIG_KEYS.GROUP = WIDGET_CONFIG_KEYS.PANEL;
WIDGET_CONFIG_KEYS.PUSH_BUTTON = WIDGET_CONFIG_KEYS.BUTTON;
WIDGET_CONFIG_KEYS.POPUP_BUTTON = WIDGET_CONFIG_KEYS.NAVIGATION_BUTTON;

/**
 * What each catalog type is for. Most catalog rows have no description, so
 * without this the model only sees type names and keeps reaching for TEXT.
 */
export const WIDGET_PURPOSES: Record<string, string> = {
  PANEL: 'card or region container with title; parent of its content',
  GROUP: 'untitled container for regions and layout',
  POPUP: 'hidden modal container opened by POPUP_BUTTON',
  TEXT: 'titles, labels, status pills',
  ICON: `SCADA drawing or status icon. ${SCADA_CATALOG_HINT}`,
  IMAGE: 'static picture or logo',
  PROGRESS_BAR: 'level or percentage (tank level, load); vertical for tanks',
  DATETIME: 'current date and time in headers',
  BUTTON: 'command button (start, stop, reset)',
  PUSH_BUTTON: 'momentary command while pressed',
  TOGGLE_BUTTON: 'on/off command button with two labels',
  SWITCH: 'on/off switch for a boolean',
  ROCKER_BUTTON: 'step a value up/down (setpoint)',
  INPUT: 'type a value or text (setpoint, parameter)',
  SELECT: 'choose one option (mode, recipe)',
  CHECKBOX: 'tick boxes for boolean options',
  RADIO: 'old single radio; use SELECT instead',
  NAVIGATION_BUTTON: 'go to another screen; menus and tabs',
  POPUP_BUTTON: 'open a POPUP',
  LANGUAGE_SELECTOR: 'switch the HMI language',
  REALTIME_TREND: 'live line trend of tags over time',
  AREA_CHART: 'trend over time as filled areas, stacked totals',
  CHART: 'bar chart comparing values (per line, per shift)',
  PIE_CHART: 'share of a total (energy by area)',
  DONUT_CHART: 'share of a total with a center hole',
  SCATTER_CHART: 'correlation of two values (x/y points)',
  ALARM_INFO: 'one alarm or event banner with severity',
  TAG_TABLE: 'table of tag names and live values',
  DATA_TABLE:
    'rows of a database table or SELECT query; fill it with set_data_table',
  MODEL_3D:
    '3D model of a machine/line (GLB/STL/OBJ/STEP) the user uploads; only when asked. Parts (color, visible, motion: angle/spin/move along axis, eased by motionTime): inspect_model_parts, detect_model_joints/set_part_joints for robot joints, then bind_tags with part or simulate_model_parts; tag-free demo motion: mock_model_parts. Plant/line 3D layout from a floor-plan image (with or without uploaded models): add the MODEL_3D, then ALWAYS call layout_model_scene on it; add_widgets alone leaves an empty viewer, never claim machines you did not place',
  RECTANGLE: 'background block or frame',
  ELLIPSE: 'round shape or indicator lamp',
  TRIANGLE: 'arrow or direction mark',
  LINE: 'divider line',
  HTML: 'custom HTML/CSS composition; config.htmlSource and htmlFileName',
};

/** Prompt lines mapping what the user needs to the widget to use. */
export const WIDGET_CHOICE_GUIDE = [
  '- Pick widgets by need, from the catalog only: live number/KPI → TEXT bound on text (inside a PANEL card); trend over time → REALTIME_TREND (never CHART) (AREA_CHART for stacked totals); compare values → CHART with config {"chartType":"bar"} (barMode "grouped"|"stacked"); share of total → PIE_CHART or DONUT_CHART; x/y correlation → SCATTER_CHART; tank level or % → PROGRESS_BAR (orientation "vertical"); pump/motor/valve/tank/basin → add_equipment when that tool exists, else ICON scada symbol; pipe → ICON iconSet "pipe"; meter/gauge → ICON iconSet "gauge"; running/fault state → ICON color or TEXT status pill; alarm or event → ALARM_INFO; tag values table → TAG_TABLE; database table rows → DATA_TABLE filled with set_data_table, one DATA_TABLE per table (only when asked); date/time → DATETIME; titles and labels → TEXT; cards → PANEL; regions → GROUP or PANEL; screen menu/tabs → NAVIGATION_BUTTON; dialog → POPUP + POPUP_BUTTON; logo → IMAGE; dividers → LINE.',
  '- Operator input (BUTTON, PUSH_BUTTON, TOGGLE_BUTTON, SWITCH, INPUT, ROCKER_BUTTON, SELECT, CHECKBOX) only when the user asks for control; display widgets otherwise. Never draw a chart, table or gauge from TEXT/RECTANGLE pieces.',
].join('\n');

/** Known config keys of a type (frame keys included), or undefined when not documented. */
export function widgetConfigKeys(type: string): string[] | undefined {
  const keys = WIDGET_CONFIG_KEYS[type.toUpperCase()];
  return keys ? [...keys, ...FRAME_KEYS] : undefined;
}

/** Prompt lines teaching the vocabulary and the rich widgets dashboards need. */
export const WIDGET_CONFIG_GUIDE = [
  '- Widget config uses these keys only (no CSS names): every widget frame takes background, borderColor, borderWidth (number; 0 = no border, PANEL has a 1px #dbe3ef border by default), radius (number), shadowSize ("none"|"sm"|"md"|"lg"), opacity. fontWeight is a number (400, 600, 700).',
  '- Cards: PANEL with title, titleIcon, badge (status chip, e.g. "Running"), badgeColor, headerExtra (right header text), viewAll {"label":"View All (2)"}; its content widgets are its children (parentWidgetId), not loose widgets drawn on top of it.',
  '- KPI tiles: a small PANEL card holding a TEXT label (fontSize 13, color #64748b) and a TEXT value bound on text (fontSize 28, fontWeight 700), unit in the label or a TEXT next to the value. Optional ICON (iconSet "lucide") for the tile icon.',
  '- TEXT: text, color, fontSize, fontWeight, align. Status pills: TEXT with background, radius, color. BUTTON: text, icon, background, textColor, variant. Screen navigation and tabs: NAVIGATION_BUTTON with text, icon, targetScreenId, active, activeBackground. BUTTON/NAVIGATION_BUTTON icons are lucide names ("play", "square", "rotate-ccw", "triangle-alert", "layout-grid", "chart-line", "settings", "zap", "bell", "file-text"). PROGRESS_BAR: value, max, color, trackColor. DATETIME: layout "stacked", textColor.',
  '- Light dashboard look: screen background #f1f5f9, cards background #ffffff, borderColor #e2e8f0, radius 12, shadowSize "sm"; text #0f172a, secondary text #64748b.',
].join('\n');

/** Keys models use for a frame key. */
const FRAME_ALIASES: Record<string, string> = {
  backgroundColor: 'background',
  bgColor: 'background',
  bg: 'background',
  borderRadius: 'radius',
  cornerRadius: 'radius',
  border_radius: 'radius',
  boxShadow: 'shadowSize',
  shadow: 'shadowSize',
};

/** Types that read `textColor` and ignore `color`. */
const TEXT_COLOR_TYPES = new Set([
  'BUTTON',
  'PUSH_BUTTON',
  'NAVIGATION_BUTTON',
  'POPUP_BUTTON',
  'DATETIME',
]);

const FONT_WEIGHTS: Record<string, number> = {
  thin: 300,
  light: 300,
  normal: 400,
  regular: 400,
  medium: 500,
  semibold: 600,
  'semi-bold': 600,
  bold: 700,
  bolder: 800,
  extrabold: 800,
};

const SHADOW_SIZES = new Set(['none', 'sm', 'md', 'lg']);

/** Types whose `icon` is a lucide name. */
const LUCIDE_ICON_TYPES = new Set([
  'BUTTON',
  'PUSH_BUTTON',
  'NAVIGATION_BUTTON',
  'POPUP_BUTTON',
]);

/** NUMERIC_VALUE icon keys (and common words) as lucide names. */
const LUCIDE_ICONS: Record<string, string> = {
  chart: 'chart-line',
  trend: 'chart-line',
  energy: 'zap',
  power: 'zap',
  alert: 'triangle-alert',
  alarm: 'bell',
  warning: 'triangle-alert',
  overview: 'layout-grid',
  dashboard: 'layout-grid',
  grid: 'layout-grid',
  report: 'file-text',
  reports: 'file-text',
  stop: 'square',
  start: 'play',
  reset: 'rotate-ccw',
  home: 'house',
};

function px(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const match = /^\s*(-?\d+(?:\.\d+)?)\s*(px)?\s*$/i.exec(value);
  return match ? Number(match[1]) : value;
}

/**
 * CSS `border` shorthand ("none", 0, false, "1px solid #e2e8f0") as frame
 * keys. Explicit borderWidth/borderColor/borderStyle win.
 */
function borderShorthand(
  value: unknown,
  config: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (
    value === false ||
    value === 0 ||
    text === 'none' ||
    text === '0' ||
    text === 'transparent'
  ) {
    out.borderWidth = 0;
  } else if (typeof value === 'number') {
    out.borderWidth = value;
  } else if (text) {
    const width =
      /(\d+(?:\.\d+)?)px/.exec(text) ?? /^(\d+(?:\.\d+)?)\b/.exec(text);
    const style = /\b(solid|dashed|dotted|double)\b/.exec(text);
    const color = /(#[0-9a-f]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\))/.exec(text);
    out.borderWidth = width ? Number(width[1]) : 1;
    if (style) out.borderStyle = style[1];
    if (color) out.borderColor = color[1];
  }
  for (const key of Object.keys(out)) if (key in config) delete out[key];
  return out;
}

/**
 * Maps the CSS-like keys and values models write to the keys the renderers
 * read. An explicit canonical key wins over its alias. Returns the changes as
 * "from→to" so the model learns the vocabulary.
 */
export function normalizeWidgetConfig(
  type: string,
  config: Record<string, unknown>,
): { config: Record<string, unknown>; renamed: string[] } {
  const upper = type.toUpperCase();
  const out: Record<string, unknown> = {};
  const renamed: string[] = [];
  const aliases: Record<string, string> = { ...FRAME_ALIASES };
  if (TEXT_COLOR_TYPES.has(upper)) {
    aliases.color = 'textColor';
    aliases.fontColor = 'textColor';
  } else {
    aliases.fontColor = upper === 'NUMERIC_VALUE' ? 'textColor' : 'color';
    aliases.textColor = upper === 'TEXT' ? 'color' : 'textColor';
  }
  if (upper === 'TEXT') aliases.textAlign = 'align';
  for (const [key, value] of Object.entries(config)) {
    const target = aliases[key];
    if (target && target !== key) {
      if (!(target in config)) out[target] = value;
      renamed.push(`${key}→${target}`);
    } else out[key] = value;
  }
  if ('border' in out) {
    Object.assign(out, borderShorthand(out.border, out));
    delete out.border;
    renamed.push('border→borderWidth/borderColor');
  }
  if (typeof out.fontWeight === 'string') {
    const weight = FONT_WEIGHTS[out.fontWeight.trim().toLowerCase()];
    const numeric = Number(out.fontWeight);
    out.fontWeight = weight ?? (Number.isFinite(numeric) ? numeric : 400);
  }
  for (const key of ['radius', 'borderWidth', 'fontSize'])
    if (key in out) out[key] = px(out[key]);
  if ('shadowSize' in out && !SHADOW_SIZES.has(String(out.shadowSize)))
    out.shadowSize = out.shadowSize ? 'sm' : 'none';
  if (LUCIDE_ICON_TYPES.has(upper) && typeof out.icon === 'string') {
    const icon = LUCIDE_ICONS[out.icon.trim().toLowerCase()];
    if (icon) {
      renamed.push(`icon ${out.icon}→${icon}`);
      out.icon = icon;
    }
  }
  return { config: out, renamed };
}
