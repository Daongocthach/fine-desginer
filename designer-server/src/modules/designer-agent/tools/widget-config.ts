/**
 * Config vocabulary of the catalog widgets, as the web renderers read it
 * (designer-web/src/features/widgets/components). The catalog schema only
 * lists bindable properties, so models guessed CSS-like keys
 * (backgroundColor, borderRadius, fontWeight "bold") that render nothing.
 */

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
  ICON: ['iconSet', 'symbol', 'color', 'label', 'unit', 'iconShowValue'],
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
    'unit',
    'min',
    'max',
    'showGrid',
    'gridColor',
    'textColor',
  ],
  ALARM_LIST: ['title', 'showHeader', 'columns'],
  RECTANGLE: ['fill', 'stroke', 'strokeWidth'],
};
WIDGET_CONFIG_KEYS.GROUP = WIDGET_CONFIG_KEYS.PANEL;
WIDGET_CONFIG_KEYS.PUSH_BUTTON = WIDGET_CONFIG_KEYS.BUTTON;
WIDGET_CONFIG_KEYS.POPUP_BUTTON = WIDGET_CONFIG_KEYS.NAVIGATION_BUTTON;

/** Known config keys of a type (frame keys included), or undefined when not documented. */
export function widgetConfigKeys(type: string): string[] | undefined {
  const keys = WIDGET_CONFIG_KEYS[type.toUpperCase()];
  return keys ? [...keys, ...FRAME_KEYS] : undefined;
}

/** Prompt lines teaching the vocabulary and the rich widgets dashboards need. */
export const WIDGET_CONFIG_GUIDE = [
  '- Widget config uses these keys only (no CSS names): every widget frame takes background, borderColor, borderWidth (number), radius (number), shadowSize ("none"|"sm"|"md"|"lg"), opacity. fontWeight is a number (400, 600, 700).',
  '- Cards: PANEL with title, titleIcon, badge (status chip, e.g. "Running"), badgeColor, headerExtra (right header text), viewAll {"label":"View All (2)"}; its content widgets are its children (parentWidgetId), not loose widgets drawn on top of it.',
  '- KPI tiles: one NUMERIC_VALUE (default layout "card" = icon + label + value + trend chip) with label, unit, decimals, icon ("activity"|"chart"|"bell"|"box"|"clock"|"factory"|"gauge"|"settings"|"alert"|"energy"), iconBackground, iconColor, trend ("+12%"), trendColor, trendBackground. Do not rebuild it from TEXT widgets.',
  '- TEXT: text, color, fontSize, fontWeight, align. Status pills: TEXT with background, radius, color. BUTTON: text, icon, background, textColor, variant. Screen navigation and tabs: NAVIGATION_BUTTON with text, icon, targetScreenId, active, activeBackground. BUTTON/NAVIGATION_BUTTON icons are lucide names ("play", "square", "rotate-ccw", "triangle-alert", "layout-grid", "chart-line", "settings", "zap", "bell", "file-text"), not the NUMERIC_VALUE icon keys. PROGRESS_BAR: value, max, color, trackColor. DATETIME: layout "stacked", textColor.',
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
