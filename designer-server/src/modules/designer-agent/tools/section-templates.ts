import { BadRequestException } from '@nestjs/common';
import type { AgentTool } from './agent-tool.types';
import { WIDGET_LIMIT } from './agent-tool-data';
import { applyAutoLayout } from './auto-layout';
import type { Rect } from './auto-layout-config';
import { findFreeArea } from './layout';
import { findTag, projectTags } from './project-tags';
import {
  formCard,
  list,
  scalar,
  SectionBuilder,
} from './section-templates-builder';
import { oneOf, optNumber, optRecord, optString, reqString } from './tool-args';

export const ADD_SECTION_GUIDE =
  'Use add_section for standard sections instead of guessing widget pixels: header (64px), sidebar_nav (240px), kpi_row, card_grid, form_card (centered 470px login rhythm), table_panel or trend_panel. Pass content and optionally a region {x,y,width,height} and theme {background,text,muted,accent,onAccent}; code computes editable native PANEL flex/grid children and returns their names and boxes. Use literal content, and bind KPI cards only with an existing tag name explicitly supplied in card.tag. Form password fields currently produce text INPUTs with a warning because the native catalog has no password mode. Read returned geometry before adding another section; a region too small is rejected.';
const TEMPLATES = [
  'header',
  'sidebar_nav',
  'kpi_row',
  'card_grid',
  'form_card',
  'table_panel',
  'trend_panel',
] as const;

export const SECTION_TEMPLATE_TOOLS: AgentTool[] = [
  {
    name: 'add_section',
    kind: 'propose',
    description:
      'Build a proportioned native section with editable auto layout; returns created names and computed boxes.',
    args: '{template:"header"|"sidebar_nav"|"kpi_row"|"card_grid"|"form_card"|"table_panel"|"trend_panel",region?:{x,y,width,height},theme?:{background,text,muted,accent,onAccent},content:{title?,subtitle?,rightItems?:[{type:"DATETIME"|"LANGUAGE_SELECTOR"|"TEXT",text?}],items?:[{label,icon?,targetScreen?}],cards?:[{label?,value?,tag?,unit?,status?,title?,rows?:[{label,value,unit?}]}],columns?,width?,logoSrc?,eyebrow?,description?,fields?:[{label,kind:"text"|"password"|"number"|"select"|"checkbox",placeholder?}],submitLabel?,submitIcon?,tableType?:"TAG_TABLE"|"DATA_TABLE"|"ALARM_LIST"}}',
    async run(args, context) {
      const template = oneOf(args, 'template', TEMPLATES);
      const content = optRecord(args, 'content') ?? {};
      const regionArgs = optRecord(args, 'region');
      const screen = context.draft.screen;
      const b = new SectionBuilder(optRecord(args, 'theme') ?? {});
      const width = regionArgs
        ? requiredNumber(regionArgs, 'width')
        : screen.width - 48;
      const height = regionArgs
        ? requiredNumber(regionArgs, 'height')
        : screen.height - 48;
      const bindings: Array<{ id: string; tag: string }> = [];
      let root;
      if (template === 'form_card') {
        root = formCard(
          b,
          content,
          Math.min(width, optNumber(content, 'width', { min: 120 }) ?? 470),
        );
      } else if (template === 'header') {
        root = b.panel(template, width, 64, undefined, {
          direction: 'row',
          gap: 16,
          padding: { left: 24, right: 24 },
          align: 'center',
        });
        const right =
          content.rightItems === undefined
            ? []
            : list(content, 'rightItems', false);
        const rightWidth =
          right.reduce(
            (n, item) => n + (item.type === 'LANGUAGE_SELECTOR' ? 48 : 160),
            0,
          ) +
          right.length * 16;
        const text = b.panel(
          'header titles',
          width - 48 - rightWidth,
          52,
          root,
          { gap: 0, justify: 'center' },
        );
        b.text(text, reqString(content, 'title'), 30, 24);
        const subtitle = optString(content, 'subtitle');
        if (subtitle) b.text(text, subtitle, 22);
        for (const item of right) {
          const type = oneOf(item, 'type', [
            'DATETIME',
            'LANGUAGE_SELECTOR',
            'TEXT',
          ]);
          b.add(
            type,
            `header ${type}`,
            type === 'LANGUAGE_SELECTOR' ? 48 : 160,
            32,
            type === 'TEXT'
              ? { text: reqString(item, 'text'), fontSize: 15 }
              : {},
            root,
          );
        }
      } else if (template === 'sidebar_nav') {
        root = b.panel(template, 240, height, undefined, {
          padding: 16,
          gap: 8,
        });
        for (const item of list(content, 'items')) {
          const icon = optString(item, 'icon');
          const target = optString(item, 'targetScreen');
          b.add(
            'NAVIGATION_BUTTON',
            reqString(item, 'label'),
            208,
            48,
            {
              text: reqString(item, 'label'),
              fontSize: 15,
              contentAlign: 'start',
              ...(icon ? { icon } : {}),
              ...(target ? { targetScreenId: target } : {}),
            },
            root,
          );
        }
      } else if (template === 'kpi_row' || template === 'card_grid') {
        const cards = list(content, 'cards');
        const columns =
          template === 'kpi_row'
            ? cards.length
            : (optNumber(content, 'columns', { min: 1, max: 50 }) ?? 3);
        if (!Number.isInteger(columns))
          throw new BadRequestException('columns must be an integer.');
        const rows = Math.ceil(cards.length / columns);
        const cardHeight =
          template === 'kpi_row'
            ? 154
            : Math.max(
                ...cards.map(
                  (card) => 82 + list(card, 'rows', false).length * 36,
                ),
              );
        root = b.panel(
          template,
          width,
          cardHeight * rows + 16 * (rows - 1),
          undefined,
          {
            mode: 'grid',
            columns: Array<string>(columns).fill('1fr'),
            gap: 16,
          },
        );
        for (const card of cards) {
          const panel = b.panel(
            `card: ${reqString(card, template === 'kpi_row' ? 'label' : 'title')}`,
            (width - 16 * (columns - 1)) / columns,
            cardHeight,
            root,
            { padding: 20, gap: 8 },
          );
          b.text(
            panel,
            reqString(card, template === 'kpi_row' ? 'label' : 'title'),
            22,
            template === 'kpi_row' ? 12 : 24,
            template === 'kpi_row',
          );
          if (template === 'kpi_row') {
            const tag = optString(card, 'tag');
            const value = b.text(
              panel,
              card.value === undefined && tag ? '—' : scalar(card, 'value'),
              40,
              32,
            );
            if (tag) bindings.push({ id: value.id!, tag });
            const footer = [optString(card, 'unit'), optString(card, 'status')]
              .filter(Boolean)
              .join(' · ');
            if (footer) b.text(panel, footer);
          } else
            for (const row of list(card, 'rows', false))
              b.text(
                panel,
                `${reqString(row, 'label')}: ${scalar(row, 'value')} ${optString(row, 'unit') ?? ''}`,
                28,
              );
        }
      } else {
        root = b.panel(template, width, height, undefined, {
          padding: 24,
          gap: 16,
        });
        b.text(root, reqString(content, 'title'), 32, 24);
        const type =
          template === 'trend_panel'
            ? 'REALTIME_TREND'
            : oneOf(
                content,
                'tableType',
                ['TAG_TABLE', 'DATA_TABLE', 'ALARM_LIST'],
                'TAG_TABLE',
              );
        b.add(
          type,
          `${template} content`,
          width - 48,
          height - 96,
          { layoutItem: { width: 'fill', height: 'fill' } },
          root,
        );
      }
      const size = root.position as Rect;
      if (size.width > width || size.height > height)
        throw new BadRequestException('Region too small for this section.');
      const occupied = context.draft.widgets.map(
        (widget) =>
          ({ id: widget.id!, ...widget.position }) as Rect & { id: string },
      );
      const centerDefault = template === 'form_card' && !occupied.length;
      const origin = regionArgs
        ? {
            x: requiredNumber(regionArgs, 'x', 0),
            y: requiredNumber(regionArgs, 'y', 0),
          }
        : centerDefault
          ? { x: 24, y: 24 }
          : findFreeArea(occupied, size, screen);
      if (!origin)
        throw new BadRequestException(
          'No free area for this section; supply a region.',
        );
      const region = { ...origin, width, height };
      size.x =
        origin.x + (template === 'form_card' ? (width - size.width) / 2 : 0);
      size.y =
        origin.y +
        (template === 'form_card' && (regionArgs || centerDefault)
          ? (height - size.height) / 2
          : 0);
      if (!regionArgs && !centerDefault && template === 'form_card')
        size.x = origin.x;
      applyAutoLayout(b.widgets, screen);
      validateGeometry(b, region, screen);
      if (context.draft.widgets.length + b.widgets.length > WIDGET_LIMIT)
        throw new BadRequestException(`Maximum ${WIDGET_LIMIT} widgets.`);
      const tags = bindings.length ? await projectTags(context) : [];
      for (const binding of bindings) {
        const tag = findTag(tags, binding.tag, 'card.tag');
        b.widgets.find((widget) => widget.id === binding.id)!.bindings = [
          { property: 'text', tagId: tag.id, bindingType: 'READ', config: {} },
        ];
      }
      const ids = context.draft.addWidgets(b.widgets);
      return {
        ids,
        widgets: context.draft.widgets
          .filter((widget) => ids.includes(widget.id!))
          .map((widget) => ({
            id: widget.id,
            name: widget.name,
            type: widget.type,
            box: widget.position,
          })),
        warnings: b.warnings,
      };
    },
  },
];

function requiredNumber(args: Record<string, unknown>, key: string, min = 1) {
  const value = optNumber(args, key, { min });
  if (value === undefined) throw new BadRequestException(`Missing ${key}.`);
  return value;
}
function validateGeometry(
  b: SectionBuilder,
  region: Rect,
  screen: { width: number; height: number },
) {
  const inside = (a: Rect, p: Rect) =>
    a.width > 0 &&
    a.height > 0 &&
    a.x >= p.x - 0.01 &&
    a.y >= p.y - 0.01 &&
    a.x + a.width <= p.x + p.width + 0.01 &&
    a.y + a.height <= p.y + p.height + 0.01;
  for (const widget of b.widgets) {
    const box = widget.position as Rect;
    const parent = b.widgets.find((item) => item.id === widget.parentWidgetId);
    if (
      !inside(box, parent ? (parent.position as Rect) : region) ||
      !inside(box, { x: 0, y: 0, ...screen })
    )
      throw new BadRequestException('Region too small for section content.');
    for (const sibling of b.widgets) {
      if (
        sibling === widget ||
        sibling.parentWidgetId !== widget.parentWidgetId
      )
        continue;
      const other = sibling.position as Rect;
      if (
        box.x < other.x + other.width - 1 &&
        box.x + box.width > other.x + 1 &&
        box.y < other.y + other.height - 1 &&
        box.y + box.height > other.y + 1
      )
        throw new BadRequestException('Region too small for section spacing.');
    }
  }
}
