import { BadRequestException } from '@nestjs/common';
import { migrateRetiredEquipment } from '../../../hmi-core/retired-equipment';
import { sortActions } from '../../../hmi-core/script-actions';
import type {
  ScreenDesignActionDto,
  ScreenDesignWidgetDto,
} from '../../screens/dto/save-screen-design.dto';
import { WIDGET_LIMIT } from './agent-tool-data';
import type { AgentToolContext } from './agent-tool.types';
import { readAutoLayout } from './auto-layout';
import { SCADA_SYMBOL_IDS, scadaSymbol } from './scada-library';
import {
  GAUGE_STYLES,
  PIPE_SHAPES,
  type ScadaSymbolRow,
} from './scada-symbols';
import {
  TAG_ROLES,
  TAG_ROLE_NAMES,
  normalizeText,
  type TagRole,
} from './tag-roles';
import { optRecord, stringList, type ToolArgs } from './tool-args';

/** Tag ids bound or written anywhere in the project (stored screens). */
export async function usedTagIds(context: AgentToolContext, ids?: string[]) {
  const bindings = await context.prisma.widgetBinding.findMany({
    where: {
      ...(ids ? { tagId: { in: ids } } : {}),
      // The draft replaces the stored widgets of this screen.
      widget: {
        screenId: { not: context.draft.screen.id },
        screen: { projectId: context.draft.screen.projectId },
      },
    },
    select: {
      tagId: true,
      property: true,
      widget: {
        select: {
          id: true,
          name: true,
          screen: { select: { id: true, name: true } },
        },
      },
    },
  });
  const actions = await context.prisma.widgetAction.findMany({
    where: {
      action: { in: ['WRITE_TAG', 'write_tag', 'writeTag'] },
      widget: {
        screenId: { not: context.draft.screen.id },
        screen: { projectId: context.draft.screen.projectId },
      },
      ...(ids ? { target: { in: ids } } : {}),
    },
    select: {
      target: true,
      widget: { select: { name: true, screen: { select: { name: true } } } },
    },
  });
  const used = new Map<
    string,
    { screen: string; widget: string; property: string }[]
  >();
  for (const binding of bindings)
    used.set(binding.tagId, [
      ...(used.get(binding.tagId) ?? []),
      {
        screen: binding.widget.screen.name,
        widget: binding.widget.name,
        property: binding.property,
      },
    ]);
  for (const action of actions)
    if (action.target)
      used.set(action.target, [
        ...(used.get(action.target) ?? []),
        {
          screen: action.widget.screen.name,
          widget: action.widget.name,
          property: 'WRITE_TAG',
        },
      ]);
  for (const widget of context.draft.widgets) {
    for (const binding of widget.bindings ?? [])
      used.set(binding.tagId, [
        ...(used.get(binding.tagId) ?? []),
        {
          screen: '(màn hình này)',
          widget: widget.name,
          property: binding.property,
        },
      ]);
    for (const action of widget.actions ?? [])
      if (
        action.target &&
        String(action.action ?? action.type).toUpperCase() === 'WRITE_TAG'
      )
        used.set(action.target, [
          ...(used.get(action.target) ?? []),
          {
            screen: '(màn hình này)',
            widget: widget.name,
            property: 'WRITE_TAG',
          },
        ]);
  }
  return used;
}

export function orderedActions<
  T extends { event?: string; sortOrder?: number },
>(actions: readonly T[]): T[] {
  const byEvent = new Map<string, T[]>();
  for (const action of actions) {
    const key = String(action.event ?? '').toUpperCase();
    byEvent.set(key, [...(byEvent.get(key) ?? []), action]);
  }
  return [...byEvent.values()].flatMap((group) => sortActions(group));
}

export function formatWidgetAction(action: ScreenDesignActionDto) {
  return {
    event: action.event,
    action: action.action ?? action.type ?? '',
    target: action.target ?? null,
    config: action.config ?? {},
    ...(typeof action.sortOrder === 'number'
      ? { sortOrder: action.sortOrder }
      : {}),
  };
}

export function summarizeWidget(widget: ScreenDesignWidgetDto) {
  const position = widget.position ?? {};
  const layout = readAutoLayout(widget.config);
  return {
    id: widget.id,
    name: widget.name,
    type: widget.type,
    x: position.x,
    y: position.y,
    w: position.width,
    h: position.height,
    ...(widget.parentWidgetId ? { parent: widget.parentWidgetId } : {}),
    ...(layout ? { layout: layout.mode } : {}),
    ...(widget.locked ? { locked: true } : {}),
    ...(widget.visible === false ? { hidden: true } : {}),
    ...(widget.bindings?.length
      ? { bound: widget.bindings.map((binding) => binding.property) }
      : {}),
    ...(widget.actions?.length
      ? { actions: orderedActions(widget.actions).map(formatWidgetAction) }
      : {}),
  };
}

/** Types the editor shows as layers that hold children (layer-tree.utils.ts). */
export const CONTAINER_TYPES = new Set([
  'GROUP',
  'FRAME',
  'PANEL',
  'CONTAINER',
]);

export function isContainer(widget: ScreenDesignWidgetDto) {
  return (
    CONTAINER_TYPES.has(widget.type.toUpperCase()) ||
    Boolean(widget.config?.layer) ||
    Boolean(readAutoLayout(widget.config))
  );
}

export function assertContainer(parent: ScreenDesignWidgetDto, label: string) {
  if (!isContainer(parent))
    throw new BadRequestException(
      `${label}: "${parent.name}" (${parent.type}) không chứa được widget con. Cha phải là PANEL, GROUP hoặc widget có autoLayout.`,
    );
}

/**
 * Checked `autoLayout`/`layoutItem` of a tool item, given at the top level or
 * inside its config.
 */
export function layoutConfig(
  item: ToolArgs,
  config: Record<string, unknown>,
  label: string,
): Record<string, unknown> {
  const inConfig = (key: string) => {
    const value = config[key];
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : undefined;
  };
  const out: Record<string, unknown> = {};
  const autoLayout = optRecord(item, 'autoLayout') ?? inConfig('autoLayout');
  if (autoLayout) {
    if (!readAutoLayout({ autoLayout }))
      throw new BadRequestException(
        `${label}.autoLayout: mode phải là "flex" hoặc "grid".`,
      );
    out.autoLayout = autoLayout;
  }
  const layoutItem = optRecord(item, 'layoutItem') ?? inConfig('layoutItem');
  if (layoutItem) out.layoutItem = layoutItem;
  return out;
}

export function targetIds(
  args: ToolArgs,
  context: AgentToolContext,
  key = 'ids',
) {
  const ids = stringList(args, key, WIDGET_LIMIT);
  const chosen = ids.length ? ids : context.selection;
  if (!chosen.length)
    throw new BadRequestException(`Thiếu "${key}" và chưa chọn widget nào.`);
  return chosen;
}

/* ---------------------------------------------------------- role helpers */

/** Roles a widget's bindable property can show, guessed from type, name and label. */
export function widgetRoles(
  widget: ScreenDesignWidgetDto,
): { property: string; role: TagRole }[] {
  widget = migrateRetiredEquipment(widget);
  const type = widget.type.toUpperCase();
  const config = (widget.config ?? {}) as Record<string, unknown>;
  const text = normalizeText(
    [widget.name, typeof config.label === 'string' ? config.label : ''].join(
      ' ',
    ),
  );
  const named = (fallback: TagRole): TagRole => {
    for (const role of TAG_ROLE_NAMES)
      if (
        TAG_ROLES[role].keywords.some((word) =>
          ` ${text} `.includes(` ${word} `),
        )
      )
        return role;
    return fallback;
  };
  switch (type) {
    case 'ICON': {
      if (config.iconSet === 'gauge')
        return [{ property: 'value', role: named('value') }];
      if (typeof config.iconLevelProperty === 'string')
        return [{ property: config.iconLevelProperty, role: 'level' }];
      if (config.iconStatusEnabled !== true) return [];
      // Status dots (former LED/indicator) read "value"; equipment reads running/open.
      if (config.iconStatusProperty === 'value')
        return [{ property: 'value', role: named('run') }];
      const open = config.iconStatusProperty === 'open';
      return [
        { property: open ? 'open' : 'running', role: open ? 'open' : 'run' },
        { property: 'alarm', role: 'fault' },
      ];
    }
    case 'NUMERIC_VALUE':
    case 'PROGRESS_BAR':
      return [{ property: 'value', role: named('value') }];
    default:
      return [];
  }
}

/** Equipment words of a widget: its name without role words ("Bơm P101 - tốc độ" → "Bơm P101"). */
export function equipmentOf(widget: ScreenDesignWidgetDto) {
  return widget.name.split(/\s[-–:|]\s/)[0];
}

/**
 * The library symbol an ICON shows, rejecting ids that do not exist and pipe
 * shapes or gauge styles the renderer does not draw.
 */
export function scadaSymbolOf(
  type: string,
  config: Record<string, unknown>,
  label: string,
): ScadaSymbolRow | undefined {
  if (type.toUpperCase() !== 'ICON') return;
  if (
    config.iconSet === 'pipe' &&
    config.pipeShape !== undefined &&
    !PIPE_SHAPE_SIZES.has(String(config.pipeShape))
  )
    throw new BadRequestException(
      `${label}: pipeShape "${String(config.pipeShape)}" không hợp lệ. Dùng một trong: ${[...PIPE_SHAPE_SIZES.keys()].join(', ')}.`,
    );
  if (
    config.iconSet === 'gauge' &&
    config.gaugeStyle !== undefined &&
    !GAUGE_STYLES.includes(String(config.gaugeStyle))
  )
    throw new BadRequestException(
      `${label}: gaugeStyle "${String(config.gaugeStyle)}" không hợp lệ. Dùng một trong: ${GAUGE_STYLES.join(', ')}.`,
    );
  if (config.iconSet !== 'scada' || typeof config.symbol !== 'string') return;
  const found = scadaSymbol(config.symbol);
  if (!found)
    throw new BadRequestException(
      `${label}: không có SCADA symbol "${config.symbol}". Chỉ có: ${SCADA_SYMBOL_IDS.join(', ')}. Đường ống là ICON {"iconSet":"pipe","pipeShape":...}, đồng hồ là ICON {"iconSet":"gauge"}.`,
    );
  return found;
}

/** Default frame of each pipe shape. */
export const PIPE_SHAPE_SIZES = new Map(
  PIPE_SHAPES.map((pipe) => {
    const [width, height] = pipe.size.split('x').map(Number);
    return [pipe.shape, { width, height }];
  }),
);

/** Default frame of a flexible pipe ICON, or undefined for other widgets. */
export function pipeFrame(type: string, config: Record<string, unknown>) {
  if (type.toUpperCase() !== 'ICON' || config.iconSet !== 'pipe') return;
  return PIPE_SHAPE_SIZES.get(
    typeof config.pipeShape === 'string' ? config.pipeShape : 'lr',
  );
}

/** Size keeping the symbol's aspect ratio when a side is not given. */
export function symbolSize(
  symbol: ScadaSymbolRow,
  width: number | undefined,
  height: number | undefined,
) {
  const ratio = symbol[5] / symbol[4];
  if (width !== undefined && height !== undefined) return { width, height };
  if (width !== undefined) return { width, height: width * ratio };
  if (height !== undefined) return { width: height / ratio, height };
  const fallback = Math.min(symbol[4], 160);
  return { width: fallback, height: fallback * ratio };
}
