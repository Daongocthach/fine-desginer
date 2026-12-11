import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { ScreenDesignWidgetDto } from '../../screens/dto/save-screen-design.dto';
import {
  WIDGET_LIMIT,
  paletteDefinitions,
  projectScreens,
} from './agent-tool-data';
import {
  assertContainer,
  layoutConfig,
  pipeFrame,
  scadaSymbolOf,
  symbolSize,
  targetIds,
} from './agent-tool-widgets';
import type { AgentTool } from './agent-tool.types';
import { readAutoLayout } from './auto-layout';
import { absoluteChildPosition, hugContainers } from './fit-layout';
import { LAYOUT_MODES, arrange, type LayoutMode } from './layout';
import {
  objectList,
  oneOf,
  optBoolean,
  optNumber,
  optRecord,
  optString,
  reqString,
  stringList,
} from './tool-args';
import { normalizeWidgetConfig } from './widget-config';
import { isTextDecimals, setTemplateDecimals } from './text-value-template';

/**
 * A TEXT text template ignores config.decimals: its decimals are the `fixed` filter. Setting
 * config.decimals rewrites that filter so the reading really changes, keeping the tags.
 */
function syncTextDecimals(widget: ScreenDesignWidgetDto, decimals: unknown) {
  const template = widget.config?.textTemplate as { source?: unknown } | undefined;
  if (widget.type.toUpperCase() !== 'TEXT' || typeof template?.source !== 'string') return;
  // null drops `fixed` (the viewer's default of 2 decimals).
  if (decimals !== null && !isTextDecimals(decimals))
    throw new BadRequestException(
      `${widget.name}: "decimals" phải là số nguyên từ 0 đến 10.`,
    );
  widget.config = {
    ...widget.config,
    textTemplate: { ...template, source: setTemplateDecimals(template.source, decimals) },
  };
}

/** Tools that add, change, remove and arrange widgets. */
export const WIDGET_EDIT_TOOLS: AgentTool[] = [
  {
    name: 'add_widgets',
    kind: 'propose',
    description:
      'Add catalog widgets as a layer tree (absolute px). A parent (PANEL/GROUP) comes before its children; children name it by parentWidgetId = an existing id or the ref of an earlier item. Containers with autoLayout place their children (x/y of those children are not needed). Returns new ids and ref→id.',
    args: '{widgets:[{ref?,type,name,x?,y?,width?,height?,config?,parentWidgetId?,autoLayout?:{mode:"flex"|"grid",direction?:"row"|"column",gap?,padding?,align?:"start"|"center"|"end"|"stretch",justify?:"start"|"center"|"end"|"between",wrap?,columns?:["1fr","240px"],rows?},layoutItem?:{width?:"fixed"|"fill",height?:"fixed"|"fill",grow?,columnSpan?,rowSpan?}}]}',
    async run(args, context) {
      const items = objectList(args, 'widgets', 100);
      const catalog = new Map(
        (await paletteDefinitions(context)).map((item) => [item.type, item]),
      );
      if (context.draft.widgets.length + items.length > WIDGET_LIMIT)
        throw new BadRequestException(`Tối đa ${WIDGET_LIMIT} widget.`);
      const renamed = new Set<string>();
      // Widgets of this call by ref, so children can name a parent added with them.
      const byRef = new Map<string, ScreenDesignWidgetDto>();
      const widgets: ScreenDesignWidgetDto[] = [];
      // Containers added without a size, sized to their children afterwards.
      const unsized = new Map<string, { width: boolean; height: boolean }>();
      items.forEach((item, index) => {
        const label = `widgets[${index}]`;
        const type = reqString(item, 'type', 100).toUpperCase();
        const definition = catalog.get(type);
        if (!definition)
          throw new BadRequestException(
            `${label}: không có loại ${type}. Dùng search_widget_types.`,
          );
        const parentRef = optString(item, 'parentWidgetId', 200);
        const parent = parentRef
          ? (byRef.get(parentRef) ?? context.draft.widget(parentRef))
          : undefined;
        const normalized = normalizeWidgetConfig(
          type,
          optRecord(item, 'config') ?? {},
        );
        for (const change of normalized.renamed) renamed.add(change);
        const config = {
          ...normalized.config,
          ...layoutConfig(item, normalized.config, label),
        };
        if (parent) assertContainer(parent, label);
        const width = optNumber(item, 'width', { min: 1 });
        const height = optNumber(item, 'height', { min: 1 });
        const symbol = scadaSymbolOf(type, config, label);
        const pipe = pipeFrame(type, config);
        const size = symbol
          ? symbolSize(symbol, width, height)
          : {
              width: width ?? pipe?.width ?? definition.defaultWidth,
              height: height ?? pipe?.height ?? definition.defaultHeight,
            };
        const rect = {
          // A child placed by its parent's auto layout starts at the parent.
          x: Math.round(optNumber(item, 'x') ?? parent?.position?.x ?? 0),
          y: Math.round(optNumber(item, 'y') ?? parent?.position?.y ?? 0),
          width: Math.round(size.width),
          height: Math.round(size.height),
        };
        if (
          parent &&
          !readAutoLayout(parent.config) &&
          optNumber(item, 'x') !== undefined &&
          optNumber(item, 'y') !== undefined
        )
          Object.assign(rect, absoluteChildPosition(parent, rect));
        const id = randomUUID();
        if (config.autoLayout && (width === undefined || height === undefined))
          unsized.set(id, {
            width: width === undefined,
            height: height === undefined,
          });
        const widget = {
          id,
          name: reqString(item, 'name', 200),
          type,
          parentWidgetId: parent?.id ?? null,
          position: { ...rect, rotation: 0 },
          visible: true,
          locked: false,
          config,
          bindings: [],
          actions: [],
        } as ScreenDesignWidgetDto;
        const ref = optString(item, 'ref', 100);
        if (ref) {
          if (byRef.has(ref))
            throw new BadRequestException(`${label}: ref "${ref}" bị trùng.`);
          byRef.set(ref, widget);
        }
        widgets.push(widget);
      });
      hugContainers(widgets, unsized);
      const ids = context.draft.addWidgets(widgets);
      const refs = Object.fromEntries(
        [...byRef].map(([ref, widget]) => [ref, widget.id]),
      );
      return {
        ids,
        ...(byRef.size ? { refs } : {}),
        ...(renamed.size ? { configKeysFixed: [...renamed] } : {}),
      };
    },
  },
  {
    name: 'update_widgets',
    kind: 'propose',
    description:
      'Change name, position, size, zIndex, visible, config (merged), parent (parentWidgetId, null = screen) or autoLayout/layoutItem (same shape as add_widgets). Move loose widgets into a PANEL/GROUP to give a screen layers. TEXT with a text template: config.decimals 0-10 (null = default 2) rewrites fixed:<n> in every number placeholder (bindings kept; map/bool placeholders unchanged).',
    args: '{updates:[{id,name?,x?,y?,width?,height?,zIndex?,visible?,config?,parentWidgetId?,autoLayout?,layoutItem?}]}',
    async run(args, context) {
      const updates = objectList(args, 'updates', 200);
      const renamed = new Set<string>();
      for (const update of updates) {
        const widget = context.draft.widget(reqString(update, 'id', 100));
        const name = optString(update, 'name', 200);
        if (name) widget.name = name;
        const position = { ...widget.position };
        for (const key of ['x', 'y', 'width', 'height', 'zIndex'] as const) {
          const value = optNumber(
            update,
            key,
            key === 'width' || key === 'height' ? { min: 1 } : {},
          );
          if (value !== undefined) position[key] = Math.round(value);
        }
        widget.position = position;
        const visible = optBoolean(update, 'visible');
        if (visible !== undefined) widget.visible = visible;
        const config = optRecord(update, 'config');
        const normalized = normalizeWidgetConfig(widget.type, config ?? {});
        for (const change of normalized.renamed) renamed.add(change);
        const layout = layoutConfig(
          update,
          normalized.config,
          `${widget.name}`,
        );
        if (config || Object.keys(layout).length)
          widget.config = {
            ...(widget.config ?? {}),
            ...normalized.config,
            ...layout,
          };
        if (config && 'decimals' in config)
          syncTextDecimals(widget, config.decimals);
        // Only a symbol this update sets is checked; old screens may keep others.
        if (
          config &&
          ['symbol', 'iconSet', 'pipeShape', 'gaugeStyle'].some(
            (key) => key in config,
          )
        )
          scadaSymbolOf(widget.type, widget.config ?? {}, widget.name);
        if ('parentWidgetId' in update) {
          const parentRef = optString(update, 'parentWidgetId', 200);
          const parent = parentRef ? context.draft.widget(parentRef) : null;
          if (parent) {
            assertContainer(parent, widget.name);
            // A widget cannot go inside itself or one of its children.
            const seen = new Set<string>();
            for (
              let current: ScreenDesignWidgetDto | undefined = parent;
              current && !seen.has(current.id!);
              current = context.draft.widgets.find(
                (item) => item.id === current?.parentWidgetId,
              )
            ) {
              if (current.id === widget.id)
                throw new BadRequestException(
                  `"${widget.name}" không thể nằm trong chính nó hoặc widget con của nó.`,
                );
              seen.add(current.id!);
            }
          }
          widget.parentWidgetId = parent?.id ?? null;
        }
      }
      return {
        updated: updates.length,
        ...(renamed.size ? { configKeysFixed: [...renamed] } : {}),
      };
    },
  },
  {
    name: 'remove_widgets',
    kind: 'propose',
    description: 'Remove widgets and their children.',
    args: '{ids[]}',
    async run(args, context) {
      return {
        removed: context.draft.removeWidgets(
          stringList(args, 'ids', WIDGET_LIMIT, true),
        ),
      };
    },
  },
  {
    name: 'set_screen',
    kind: 'propose',
    description:
      'Update screen properties: background color, name, description, width, height.',
    args: '{background?,name?,description?,width?,height?}',
    async run(args, context) {
      const background = optString(args, 'background', 100);
      let name: string | undefined;
      if ('name' in args && args.name !== undefined) {
        if (typeof args.name !== 'string')
          throw new BadRequestException('"name" phải là chuỗi.');
        const trimmed = args.name.trim();
        if (!trimmed) throw new BadRequestException('"name" không được rỗng.');
        if (trimmed.length > 150)
          throw new BadRequestException('"name" dài quá 150 ký tự.');
        const duplicate = (await projectScreens(context)).find(
          (screen) =>
            screen.id !== context.draft.screen.id &&
            screen.name.trim().toLowerCase() === trimmed.toLowerCase(),
        );
        if (duplicate)
          throw new BadRequestException(
            `Tên màn hình "${trimmed}" đã tồn tại trong dự án.`,
          );
        name = trimmed;
      }
      let description: string | undefined;
      if ('description' in args && args.description !== undefined) {
        if (args.description === null) {
          description = '';
        } else {
          if (typeof args.description !== 'string')
            throw new BadRequestException('"description" phải là chuỗi.');
          if (args.description.length > 1000)
            throw new BadRequestException('"description" dài quá 1000 ký tự.');
          description = args.description.trim();
        }
      }
      const rawWidth = optNumber(args, 'width', { min: 1, max: 16384 });
      const rawHeight = optNumber(args, 'height', { min: 1, max: 16384 });
      const width = rawWidth === undefined ? undefined : Math.round(rawWidth);
      const height =
        rawHeight === undefined ? undefined : Math.round(rawHeight);
      const patch: Partial<{
        background: string;
        name: string;
        description: string;
        width: number;
        height: number;
      }> = {};
      if (background !== undefined) patch.background = background;
      if (name !== undefined) patch.name = name;
      if (description !== undefined) patch.description = description;
      if (width !== undefined) patch.width = width;
      if (height !== undefined) patch.height = height;
      if (!Object.keys(patch).length)
        throw new BadRequestException(
          'Cần ít nhất một thuộc tính: background, name, description, width, height.',
        );
      context.draft.document.screen = {
        ...context.draft.document.screen,
        ...patch,
      };
      if (patch.name !== undefined) context.draft.screen.name = patch.name;
      if (patch.width !== undefined) context.draft.screen.width = patch.width;
      if (patch.height !== undefined)
        context.draft.screen.height = patch.height;
      return patch;
    },
  },
  {
    name: 'arrange',
    kind: 'propose',
    description: `Arrange widgets (default: selection): ${LAYOUT_MODES.join(', ')}.`,
    args: '{ids?,mode,gap?,columns?,x?,y?}',
    async run(args, context) {
      const ids = targetIds(args, context);
      const mode = oneOf(args, 'mode', LAYOUT_MODES) as LayoutMode;
      const x = optNumber(args, 'x');
      const y = optNumber(args, 'y');
      const widgets = ids.map((id) => context.draft.widget(id));
      const arranged = arrange(
        widgets.map((widget) => ({
          id: widget.id!,
          x: widget.position?.x ?? 0,
          y: widget.position?.y ?? 0,
          width: widget.position?.width ?? 0,
          height: widget.position?.height ?? 0,
        })),
        mode,
        {
          gap: optNumber(args, 'gap', { min: 0, max: 400 }),
          columns: optNumber(args, 'columns', { min: 1, max: 50 }),
          origin: x !== undefined && y !== undefined ? { x, y } : undefined,
        },
      );
      for (const box of arranged) {
        const widget = context.draft.widget(box.id);
        const dx = box.x - (widget.position?.x ?? 0);
        const dy = box.y - (widget.position?.y ?? 0);
        widget.position = { ...widget.position, ...box };
        delete (widget.position as Record<string, unknown>).id;
        // Children move with their parent.
        for (const child of context.draft.widgets)
          if (child.parentWidgetId === box.id && (dx || dy))
            child.position = {
              ...child.position,
              x: (child.position?.x ?? 0) + dx,
              y: (child.position?.y ?? 0) + dy,
            };
      }
      return { arranged: arranged.length };
    },
  },
];
