/**
 * Project widget design: the widget theme (`hmiTheme`) and named widget styles
 * (`widgetStyles`). Both are free-form JSON from the client, kept to known keys
 * and bounded sizes here so a bad payload never reaches renderers or releases.
 */

export const HMI_THEME_COLOR_TOKENS = [
  'surface',
  'surfaceMuted',
  'border',
  'borderSubtle',
  'text',
  'textSecondary',
  'textMuted',
  'accent',
] as const;

export interface HmiThemeColors {
  [token: string]: string;
}

export interface ProjectHmiTheme {
  fontFamily?: string;
  /** Corner radius of widgets in px. */
  radius?: number;
  light?: HmiThemeColors;
  dark?: HmiThemeColors;
}

export interface ProjectWidgetStyle {
  id: string;
  name: string;
  /** Widget type the style is made for (upper case, e.g. BUTTON). */
  type: string;
  config: Record<string, unknown>;
}

const MAX_STYLES = 200;
const MAX_STYLE_CONFIG_CHARS = 20_000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const shortString = (value: unknown, max: number) =>
  typeof value === 'string' && value.trim() && value.trim().length <= max
    ? value.trim()
    : undefined;

function themeColors(value: unknown): HmiThemeColors | undefined {
  if (!isRecord(value)) return undefined;
  const colors: HmiThemeColors = {};
  for (const token of HMI_THEME_COLOR_TOKENS) {
    const color = shortString(value[token], 100);
    if (color) colors[token] = color;
  }
  return Object.keys(colors).length ? colors : undefined;
}

/** Known keys of a widget theme; null when nothing is set. */
export function normalizeHmiTheme(value: unknown): ProjectHmiTheme | null {
  if (!isRecord(value)) return null;
  const theme: ProjectHmiTheme = {};
  const fontFamily = shortString(value.fontFamily, 300);
  if (fontFamily) theme.fontFamily = fontFamily;
  if (
    typeof value.radius === 'number' &&
    Number.isFinite(value.radius) &&
    value.radius >= 0 &&
    value.radius <= 64
  )
    theme.radius = value.radius;
  const light = themeColors(value.light);
  const dark = themeColors(value.dark);
  if (light) theme.light = light;
  if (dark) theme.dark = dark;
  return Object.keys(theme).length ? theme : null;
}

/** Well-formed styles only (unique ids, bounded size); anything else is dropped. */
export function normalizeWidgetStyles(value: unknown): ProjectWidgetStyle[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const styles: ProjectWidgetStyle[] = [];
  for (const raw of value) {
    if (styles.length >= MAX_STYLES) break;
    if (!isRecord(raw) || !isRecord(raw.config)) continue;
    const id = shortString(raw.id, 64);
    const name = shortString(raw.name, 100);
    const type = shortString(raw.type, 64)?.toUpperCase();
    if (!id || !name || !type || seen.has(id)) continue;
    if (JSON.stringify(raw.config).length > MAX_STYLE_CONFIG_CHARS) continue;
    seen.add(id);
    styles.push({ id, name, type, config: raw.config });
  }
  return styles;
}
