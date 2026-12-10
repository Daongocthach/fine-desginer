/**
 * Project widget design: the widget theme (`hmiTheme`). Free-form JSON from the
 * client, kept to known keys and bounded sizes here so a bad payload never
 * reaches renderers or releases.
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
