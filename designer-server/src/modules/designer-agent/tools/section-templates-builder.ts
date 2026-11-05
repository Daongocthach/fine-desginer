import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { ScreenDesignWidgetDto } from '../../screens/dto/save-screen-design.dto';
import { normalizeWidgetConfig, widgetConfigCatalog } from './widget-config';
import { objectList, optString, reqString, type ToolArgs } from './tool-args';

export type SectionNode = ScreenDesignWidgetDto;
export class SectionBuilder {
  widgets: SectionNode[] = [];
  warnings: string[] = [];
  constructor(readonly theme: ToolArgs) {}
  color(key: string, fallback: string) {
    return optString(this.theme, key, 200) ?? fallback;
  }
  add(
    type: string,
    name: string,
    width: number,
    height: number,
    config: ToolArgs = {},
    parent?: SectionNode,
  ): SectionNode {
    if (!widgetConfigCatalog(type))
      throw new BadRequestException(`Unknown widget ${type}`);
    const normalized = normalizeWidgetConfig(type, config);
    if (normalized.warnings?.length)
      throw new BadRequestException(normalized.warnings.join(' '));
    const widget: SectionNode = {
      id: randomUUID(),
      type,
      name,
      parentWidgetId: parent?.id ?? null,
      position: { x: 0, y: 0, width, height, rotation: 0 },
      config: normalized.config,
      visible: true,
      locked: false,
      bindings: [],
      actions: [],
    };
    this.widgets.push(widget);
    return widget;
  }
  panel(
    name: string,
    width: number,
    height: number,
    parent?: SectionNode,
    layout: ToolArgs = {},
  ) {
    return this.add(
      'PANEL',
      name,
      width,
      height,
      {
        background: parent
          ? 'transparent'
          : this.color('background', '#ffffff'),
        borderWidth: 0,
        radius: 12,
        autoLayout: {
          mode: 'flex',
          direction: 'column',
          gap: 14,
          padding: 0,
          ...layout,
        },
      },
      parent,
    );
  }
  text(
    parent: SectionNode,
    text: string,
    height = 22,
    size = 15,
    label = false,
  ) {
    return this.add(
      'TEXT',
      `${parent.name}: ${text}`,
      100,
      height,
      {
        text: label ? text.toUpperCase() : text,
        fontSize: size,
        color: this.color(
          label ? 'muted' : 'text',
          label ? '#64748b' : '#0f172a',
        ),
        align: 'left',
        layoutItem: { width: 'fill' },
      },
      parent,
    );
  }
}

export function list(args: ToolArgs, key: string, required = true) {
  if (!Array.isArray(args[key]))
    throw new BadRequestException(`${key} must be an array.`);
  const items = objectList(args, key, 50);
  if (required && !items.length)
    throw new BadRequestException(`${key} must not be empty.`);
  return items;
}
export function scalar(args: ToolArgs, key: string): string {
  const value = args[key];
  if (
    typeof value !== 'string' &&
    (typeof value !== 'number' || !Number.isFinite(value))
  )
    throw new BadRequestException(`${key} must be text or a finite number.`);
  return String(value);
}

export function formCard(b: SectionBuilder, content: ToolArgs, width: number) {
  const fields = list(content, 'fields');
  const top: Array<{
    text?: string;
    height: number;
    size?: number;
    src?: string;
  }> = [];
  const logo = optString(content, 'logoSrc', 2000);
  if (logo) top.push({ src: logo, height: 56 });
  const eyebrow = optString(content, 'eyebrow');
  if (eyebrow) top.push({ text: eyebrow.toUpperCase(), height: 14, size: 12 });
  top.push({ text: reqString(content, 'title'), height: 40, size: 32 });
  const description = optString(content, 'description');
  if (description) top.push({ text: description, height: 44, size: 15 });
  // Every field is a 14px label, 7px gap and 46px control.
  const heights = [
    ...top.map((item) => item.height),
    ...fields.map(() => 67),
    48,
  ];
  const height =
    60 + heights.reduce((a, v) => a + v, 0) + 14 * (heights.length - 1);
  const root = b.panel('form_card', width, height, undefined, { padding: 30 });
  for (const item of top) {
    if (item.src)
      b.add(
        'IMAGE',
        'form logo',
        width - 60,
        item.height,
        { src: item.src, objectFit: 'contain', layoutItem: { width: 'fill' } },
        root,
      );
    else b.text(root, item.text!, item.height, item.size);
  }
  for (const field of fields) {
    const label = reqString(field, 'label');
    const kind = reqString(field, 'kind');
    if (!['text', 'password', 'number', 'select', 'checkbox'].includes(kind))
      throw new BadRequestException(`Unsupported field kind ${kind}`);
    const group = b.panel(`field: ${label}`, width - 60, 67, root, { gap: 7 });
    b.text(group, label, 14, 12, true);
    if (kind === 'password')
      b.warnings.push(
        `${label}: native INPUT has no password masking; created a text input.`,
      );
    const type =
      kind === 'select' ? 'SELECT' : kind === 'checkbox' ? 'CHECKBOX' : 'INPUT';
    const config: ToolArgs = { label, layoutItem: { width: 'fill' } };
    if (type !== 'CHECKBOX') {
      config.fontSize = 15;
      const placeholder = optString(field, 'placeholder');
      if (placeholder) config.placeholder = placeholder;
    }
    if (type === 'INPUT')
      config.inputType = kind === 'number' ? 'number' : 'text';
    b.add(type, `input: ${label}`, width - 60, 46, config, group);
  }
  b.add(
    'BUTTON',
    'form submit',
    width - 60,
    48,
    {
      text: reqString(content, 'submitLabel'),
      fontSize: 15,
      ...(optString(content, 'submitIcon')
        ? { icon: optString(content, 'submitIcon') }
        : {}),
      background: b.color('accent', '#2563eb'),
      textColor: b.color('onAccent', '#ffffff'),
      layoutItem: { width: 'fill' },
    },
    root,
  );
  return root;
}
