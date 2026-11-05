import type { ScreenDesignWidgetDto } from '../../screens/dto/save-screen-design.dto';
import { normalizeWidgetConfig } from '../tools/widget-config';
import type { Box, Extraction, ImportArgs } from './types';
const number = (s: string | undefined, fallback = 0) =>
  Number.parseFloat(s ?? '') || fallback;
export function mapExtraction(
  source: Extraction,
  screen: Box,
  args: Pick<ImportArgs, 'fit' | 'region'>,
  existingNames: string[] = [],
) {
  const region = args.region ?? screen;
  const root = source.root;
  const fit =
    args.fit ??
    (root.width <= region.width && root.height <= region.height
      ? 'center'
      : 'scale');
  const scale =
    fit === 'scale'
      ? Math.min(region.width / root.width, region.height / root.height)
      : 1;
  const x =
    region.x + (fit === 'none' ? 0 : (region.width - root.width * scale) / 2);
  const y =
    region.y + (fit === 'none' ? 0 : (region.height - root.height * scale) / 2);
  const names = new Set(existingNames),
    notes = new Set(source.notes);
  const widgets: ScreenDesignWidgetDto[] = [];
  const counts: Record<string, number> = {};
  for (const item of source.elements) {
    const s = item.style;
    const type = (
      {
        box: 'RECTANGLE',
        text: 'TEXT',
        input: 'INPUT',
        checkbox: 'CHECKBOX',
        radio: 'RADIO',
        button: 'BUTTON',
        select: 'SELECT',
        image: 'IMAGE',
        icon: 'ICON',
      } as const
    )[item.role];
    if (type === 'IMAGE' && !item.assetUrl)
      throw new Error('Imported visual has no project asset');
    const fontSize = number(s.fontSize, 16) * scale;
    const font = {
      fontFamily: s.fontFamily,
      fontSize,
      fontWeight: number(s.fontWeight, 400),
    };
    const background =
      s.backgroundImage && s.backgroundImage !== 'none'
        ? `${s.backgroundImage} ${s.backgroundColor}`
        : s.backgroundColor;
    const config: Record<string, unknown> = {
      background,
      borderColor: s.borderTopColor,
      borderWidth: number(s.borderTopWidth) * scale,
      borderStyle: s.borderTopStyle,
      radius: number(s.borderTopLeftRadius) * scale,
      opacity: number(s.opacity, 1),
      shadowSize: 'none',
    };
    if (s.boxShadow && s.boxShadow !== 'none') {
      const lengths =
        s.boxShadow.replace(/rgba?\([^)]*\)/g, '').match(/-?[\d.]+px/g) ?? [];
      const blur = number(lengths[2]) * scale;
      config.shadowSize = blur < 8 ? 'sm' : blur < 30 ? 'md' : 'lg';
      notes.add('Box shadows use native sm/md/lg presets.');
    }
    if (item.role === 'box')
      Object.assign(config, {
        fill: s.backgroundImage === 'none' ? s.backgroundColor : 'transparent',
        stroke: 'transparent',
      });
    if (item.role === 'text') {
      // Direct text ranges have no CSS box background/border of their own.
      for (const key of Object.keys(config)) delete config[key];
      Object.assign(config, font, {
        text: item.text,
        color: s.color,
        align: ['left', 'center', 'right'].includes(s.textAlign)
          ? s.textAlign
          : 'left',
        verticalAlign: 'top',
        lineHeight:
          number(s.lineHeight, number(s.fontSize, 16) * 1.2) /
          number(s.fontSize, 16),
        letterSpacing: number(s.letterSpacing) * scale,
        wrap:
          item.rect.height >
          number(s.lineHeight, number(s.fontSize, 16) * 1.2) * 1.4,
      });
    }
    if (
      item.role === 'input' ||
      item.role === 'select' ||
      item.role === 'button'
    )
      Object.assign(config, font, { textColor: s.color });
    if (item.role === 'input') {
      Object.assign(config, {
        placeholder: item.placeholder,
        inputType: item.inputType === 'number' ? 'number' : 'text',
        padding: number(s.paddingLeft) * scale,
      });
      if (item.inputType === 'password')
        notes.add(
          'Native INPUT has no password mode; imported as text without a value.',
        );
      if (item.inputType === 'textarea')
        notes.add('Textarea imported as single-line INPUT.');
    }
    if (item.role === 'button')
      Object.assign(config, {
        text: item.text,
        ...(item.icon ? { icon: item.icon } : {}),
      });
    if (item.role === 'select') config.options = item.options;
    if (item.role === 'checkbox' || item.role === 'radio') {
      Object.assign(config, {
        label: item.text,
        value: !!item.checked,
        labelColor: s.color,
        checkedColor: s.color,
        uncheckedColor: s.borderTopColor,
        size:
          (item.controlSize ?? Math.min(item.rect.width, item.rect.height)) *
          scale,
      });
      notes.add('Native checkbox/radio label fonts cannot exactly match CSS.');
    }
    if (type === 'ICON')
      Object.assign(config, {
        iconSet: 'lucide',
        icon: item.icon,
        color: s.color,
      });
    if (type === 'IMAGE') {
      // The screenshot already includes the source frame, opacity and shadows.
      for (const key of Object.keys(config)) delete config[key];
      Object.assign(config, {
        src: item.assetUrl,
        objectFit: ['contain', 'cover', 'fill', 'none'].includes(s.objectFit)
          ? s.objectFit
          : 'contain',
      });
    }
    const normalized = normalizeWidgetConfig(type, config);
    normalized.warnings?.forEach((note) => notes.add(note));
    const words = (item.name || item.text || type).match(/[\p{L}\p{N}]+/gu) ?? [
      'widget',
    ];
    const base = words
      .map((word, index) =>
        index
          ? word[0].toUpperCase() + word.slice(1)
          : word[0].toLowerCase() + word.slice(1),
      )
      .join('')
      .slice(0, 180);
    let name = base,
      suffix = 2;
    while (names.has(name)) name = `${base}${suffix++}`;
    names.add(name);
    widgets.push({
      type,
      name,
      visible: true,
      locked: false,
      config: normalized.config,
      bindings: [],
      actions: [],
      position: {
        x: x + (item.rect.x - root.x) * scale,
        y: y + (item.rect.y - root.y) * scale,
        width: Math.max(1, item.rect.width * scale),
        height: Math.max(1, item.rect.height * scale),
        rotation: 0,
      },
    });
    counts[type] = (counts[type] ?? 0) + 1;
  }
  return { widgets, counts, notes: [...notes], scale, fit };
}
