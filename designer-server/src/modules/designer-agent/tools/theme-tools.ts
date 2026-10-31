import { BadRequestException } from '@nestjs/common';
import type { AgentTool } from './agent-tool.types';
import { optRecord, stringList } from './tool-args';

/** Hex colors inside any string (plain values, gradients, CSS, HTML). */
const HEX_COLOR = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi;

/** `#abc` → `#aabbcc`, lower case, so the same color matches however it is written. */
export function normalizeHex(color: string): string {
  const hex = color.trim().toLowerCase();
  return /^#[0-9a-f]{3,4}$/.test(hex)
    ? `#${[...hex.slice(1)].map((digit) => digit + digit).join('')}`
    : hex;
}

/** Top-level config keys holding a text color (`color` of TEXT, `labelColor`, ...). */
const TEXT_COLOR_KEY =
  /^(color|(text|label|title|value|font|unit|subtitle|caption|header)Color)$/i;

/** Text tokens of the HMI theme; they follow `textMap` like text color keys. */
const TEXT_TOKENS = new Set(['text', 'textSecondary', 'textMuted']);

/** Old → new colors for text and for everything else (fills, borders, lines). */
export interface ColorMaps {
  map: ReadonlyMap<string, string>;
  /** Text colors; a color it lacks falls back to `map`. */
  text: ReadonlyMap<string, string>;
}

/** Hex colors used in `value` (nested objects and arrays included), with counts. */
function collectColors(value: unknown, counts: Map<string, number>) {
  if (typeof value === 'string') {
    for (const match of value.match(HEX_COLOR) ?? []) {
      const hex = normalizeHex(match);
      counts.set(hex, (counts.get(hex) ?? 0) + 1);
    }
  } else if (Array.isArray(value)) {
    for (const item of value) collectColors(item, counts);
  } else if (value && typeof value === 'object') {
    for (const item of Object.values(value)) collectColors(item, counts);
  }
}

/** `value` with every mapped hex color replaced; `hits` counts replacements. */
export function recolorValue(
  value: unknown,
  map: ReadonlyMap<string, string>,
  hits: { count: number },
): unknown {
  if (typeof value === 'string')
    return value.replace(HEX_COLOR, (match) => {
      const next = map.get(normalizeHex(match));
      if (!next) return match;
      hits.count += 1;
      return next;
    });
  if (Array.isArray(value))
    return value.map((item) => recolorValue(item, map, hits));
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        recolorValue(item, map, hits),
      ]),
    );
  return value;
}

/** Config with its text color keys recolored by `maps.text` (else `maps.map`), the rest by `maps.map`. */
function recolorConfig(
  config: Record<string, unknown>,
  maps: ColorMaps,
  hits: { count: number },
) {
  const textFirst = new Map([...maps.map, ...maps.text]);
  return Object.fromEntries(
    Object.entries(config).map(([key, value]) => [
      key,
      recolorValue(
        value,
        TEXT_COLOR_KEY.test(key) ? textFirst : maps.map,
        hits,
      ),
    ]),
  );
}

/** Text colors and other colors of the configs, most used first. */
function colorUsage(configs: unknown[], background: unknown) {
  const text = new Map<string, number>();
  const other = new Map<string, number>();
  collectColors(background, other);
  for (const config of configs)
    if (config && typeof config === 'object')
      for (const [key, value] of Object.entries(config))
        if (key !== 'hmiTheme')
          collectColors(value, TEXT_COLOR_KEY.test(key) ? text : other);
  const list = (counts: Map<string, number>) =>
    [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 40)
      .map(([color, uses]) => ({ color, uses }));
  return { textColors: list(text), colors: list(other) };
}

/** Color map of the tool args: old hex → new hex. */
function colorMap(raw: Record<string, unknown>) {
  const map = new Map<string, string>();
  for (const [from, to] of Object.entries(raw)) {
    const source = normalizeHex(from);
    if (!/^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(source))
      throw new BadRequestException(`"${from}" không phải mã màu hex.`);
    if (typeof to !== 'string' || !/^#[0-9a-f]{3,8}$/i.test(to.trim()))
      throw new BadRequestException(`Màu mới của "${from}" phải là mã hex.`);
    map.set(source, to.trim().toLowerCase());
  }
  return map;
}

/**
 * Colors widgets draw while their config sets none: the `--hmi-*` tokens of
 * designer-web `styles/globals.css`. A widget's `config.hmiTheme` overrides
 * them (see designer-web `hmi-theme.utils.ts`), so a dark theme reaches the
 * default text and surfaces too.
 */
export const HMI_THEME_DEFAULTS: Readonly<Record<string, string>> = {
  surface: '#ffffff',
  surfaceMuted: '#f1f5f9',
  border: '#cbd5e1',
  borderSubtle: '#e2e8f0',
  text: '#0f172a',
  textSecondary: '#334155',
  textMuted: '#64748b',
  accent: '#2563eb',
};

/** TEXT color the renderer reads as the old catalog default and draws in the theme text color. */
const LEGACY_TEXT_COLOR = '#f8fafc';

/** Widget's theme after `map`: only the tokens that differ from the defaults. */
function recolorTheme(
  config: Record<string, unknown>,
  maps: ColorMaps,
  hits: { count: number },
) {
  const textFirst = new Map([...maps.map, ...maps.text]);
  const own =
    config.hmiTheme && typeof config.hmiTheme === 'object'
      ? (config.hmiTheme as Record<string, unknown>)
      : {};
  const theme: Record<string, string> = {};
  for (const [token, fallback] of Object.entries(HMI_THEME_DEFAULTS)) {
    const current = typeof own[token] === 'string' ? own[token] : fallback;
    const next = recolorValue(
      current,
      TEXT_TOKENS.has(token) ? textFirst : maps.map,
      hits,
    ) as string;
    if (normalizeHex(next) !== fallback) theme[token] = next;
  }
  return theme;
}

/** Tools that change the colors of a whole screen at once. */
export const THEME_TOOLS: AgentTool[] = [
  {
    name: 'recolor_screen',
    kind: 'propose',
    description:
      'Theme / color scheme change in ONE call: replaces old hex colors with new ones in every widget config (fills, text, borders, series, gradients, HTML), the default colors of widgets that set none (themeDefaults: text, surfaces, borders, accent) and the screen background. Call with map {} first: it lists textColors (text color keys), colors (fills, borders, lines) and themeDefaults. Then call once with map for fills/borders/lines and textMap for text colors. A color can be text in one place and a fill in another (#0f172a dark text and dark panel): textMap wins for text keys, so for a dark theme put every textColors entry and the text/textSecondary/textMuted defaults in textMap with light colors. Use this instead of update_widgets per widget for theme changes. ids limits it to those widgets and their children.',
    args: '{map:{"#oldhex":"#newhex"},textMap?:{"#oldhex":"#newhex"},ids?[]}',
    async run(args, context) {
      const maps: ColorMaps = {
        map: colorMap(optRecord(args, 'map') ?? {}),
        text: colorMap(optRecord(args, 'textMap') ?? {}),
      };
      const ids = stringList(args, 'ids', 1000);
      const draft = context.draft;
      let widgets = draft.widgets;
      if (ids.length) {
        const scope = new Set(ids.map((id) => draft.widget(id).id!));
        // Children of a chosen container change with it.
        for (let grew = true; grew;) {
          grew = false;
          for (const widget of draft.widgets)
            if (
              widget.parentWidgetId &&
              scope.has(widget.parentWidgetId) &&
              !scope.has(widget.id!)
            ) {
              scope.add(widget.id!);
              grew = true;
            }
        }
        widgets = draft.widgets.filter((widget) => scope.has(widget.id!));
      }
      if (!maps.map.size && !maps.text.size)
        return {
          themeDefaults: HMI_THEME_DEFAULTS,
          ...colorUsage(
            widgets.map((widget) => widget.config),
            ids.length ? undefined : draft.document.screen?.background,
          ),
        };
      const hits = { count: 0 };
      let changedWidgets = 0;
      for (const widget of widgets) {
        const before = hits.count;
        const { hmiTheme: _theme, ...rest } = widget.config ?? {};
        const config = recolorConfig(rest, maps, hits);
        const theme = recolorTheme(
          { hmiTheme: widget.config?.hmiTheme },
          maps,
          hits,
        );
        // A TEXT turned to the legacy color draws the theme text: make that the same color.
        if (
          widget.type.toUpperCase() === 'TEXT' &&
          typeof config.color === 'string' &&
          normalizeHex(config.color) === LEGACY_TEXT_COLOR &&
          config.color !== rest.color
        )
          theme.text = config.color;
        widget.config = Object.keys(theme).length
          ? { ...config, hmiTheme: theme }
          : config;
        if (hits.count > before) changedWidgets += 1;
      }
      const screen = draft.document.screen;
      if (!ids.length && typeof screen?.background === 'string')
        draft.document.screen = {
          ...screen,
          background: recolorValue(screen.background, maps.map, hits) as string,
        };
      return { replaced: hits.count, widgets: changedWidgets };
    },
  },
];
