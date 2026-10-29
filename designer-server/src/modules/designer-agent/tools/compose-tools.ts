import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { WIDGET_LIMIT, otherScreenWidgets } from './agent-tool-data';
import {
  equipmentOf,
  summarizeWidget,
  targetIds,
  widgetRoles,
} from './agent-tool-widgets';
import type { AgentTool } from './agent-tool.types';
import {
  EQUIPMENT_KINDS,
  EQUIPMENT_TEMPLATES,
  buildEquipmentCard,
  type EquipmentKind,
} from './equipment-templates';
import { findFreeArea } from './layout';
import { projectTags } from './project-tags';
import { compactText, matchRole, matchRoles } from './tag-roles';
import {
  oneOf,
  optBoolean,
  optLimit,
  optNumber,
  optString,
  reqString,
  stringList,
} from './tool-args';

/** Tools that compose screens: auto binding, equipment and copies. */
export const COMPOSE_TOOLS: AgentTool[] = [
  {
    name: 'auto_bind',
    kind: 'propose',
    description:
      'Bind unbound equipment/value widgets (default: selection, else screen) by widget name or equipment.',
    args: '{ids?,equipment?,minConfidence?}',
    async run(args, context) {
      const ids = stringList(args, 'ids', WIDGET_LIMIT);
      const chosen = ids.length ? ids : context.selection;
      const equipment = optString(args, 'equipment', 200);
      const min = optNumber(args, 'minConfidence', { min: 0, max: 1 }) ?? 0.45;
      const tags = await projectTags(context);
      const usedNow = new Set(
        context.draft.widgets.flatMap((widget) =>
          (widget.bindings ?? []).map((item) => item.tagId),
        ),
      );
      const widgets = (
        chosen.length
          ? chosen.map((id) => context.draft.widget(id))
          : context.draft.widgets
      ).filter((widget) => !widget.locked);
      const bound: {
        widget: string;
        property: string;
        tag: string;
        confidence: number;
      }[] = [];
      const missing: {
        widget: string;
        property: string;
        role: string;
        candidates: string[];
      }[] = [];
      for (const widget of widgets) {
        const has = new Set(
          (widget.bindings ?? []).map((item) => item.property),
        );
        for (const { property, role } of widgetRoles(widget)) {
          if (has.has(property)) continue;
          const candidates = matchRole(tags, role, {
            equipment: equipment ?? equipmentOf(widget),
            limit: 3,
            excludeIds: usedNow,
          });
          const best = candidates[0];
          if (best && best.confidence >= min) {
            context.draft.bind(widget.id!, property, best.tagId);
            usedNow.add(best.tagId);
            bound.push({
              widget: widget.name,
              property,
              tag: best.name,
              confidence: best.confidence,
            });
          } else
            missing.push({
              widget: widget.name,
              property,
              role,
              candidates: candidates.map(
                (item) => `${item.name} (${item.confidence})`,
              ),
            });
        }
      }
      return { bound, missing };
    },
  },
  {
    name: 'add_equipment',
    kind: 'propose',
    description: `Add equipment (${EQUIPMENT_KINDS.join(', ')}) in free space and bind its tags by role (when tags are on). Pump/motor/valve = one SCADA icon with run/fault status.`,
    args: '{kind,label,equipment?,x?,y?,autoBind?}',
    async run(args, context) {
      const kind = oneOf(args, 'kind', EQUIPMENT_KINDS) as EquipmentKind;
      const label = reqString(args, 'label', 150);
      const template = EQUIPMENT_TEMPLATES[kind];
      const { draft } = context;
      let x = optNumber(args, 'x');
      let y = optNumber(args, 'y');
      if (x === undefined || y === undefined) {
        const free = findFreeArea(
          draft.widgets
            .filter(
              (widget) => !widget.parentWidgetId && widget.visible !== false,
            )
            .map((widget) => ({
              id: widget.id!,
              x: widget.position?.x ?? 0,
              y: widget.position?.y ?? 0,
              width: widget.position?.width ?? 0,
              height: widget.position?.height ?? 0,
            })),
          template.size,
          draft.screen,
        );
        if (!free)
          throw new BadRequestException(
            'Màn hình không còn chỗ trống đủ lớn; hãy cho x, y.',
          );
        ({ x, y } = free);
      }
      const card = buildEquipmentCard(kind, label, {
        x: Math.round(x),
        y: Math.round(y),
      });
      const ids = draft.addWidgets(card.widgets);
      const bound: Record<string, string> = {};
      const missing: string[] = [];
      if (!context.explicitTags && optBoolean(args, 'autoBind') !== false) {
        const matches = matchRoles(
          await projectTags(context),
          card.slots.map((slot) => slot.role),
          { equipment: optString(args, 'equipment', 200) ?? label },
        );
        for (const slot of card.slots) {
          const best = matches[slot.role]?.best;
          if (!best) {
            missing.push(slot.role);
            continue;
          }
          draft.bind(ids[slot.widget], slot.property, best.tagId);
          bound[slot.role] = `${best.name} (${best.confidence})`;
        }
      }
      return {
        ids,
        position: { x, y },
        size: template.size,
        ...(context.explicitTags ? {} : { bound, missing }),
      };
    },
  },
  {
    name: 'clone_and_remap',
    kind: 'propose',
    description:
      'Copy widgets for another equipment, replacing from→to in widget names and, when tags are on, bound tag names (P101→P102).',
    args: '{ids?,from,to,dx?,dy?}',
    async run(args, context) {
      const ids = targetIds(args, context);
      const from = reqString(args, 'from', 100);
      const to = reqString(args, 'to', 100);
      const dx = optNumber(args, 'dx') ?? 0;
      const dy = optNumber(args, 'dy') ?? 0;
      const tags = await projectTags(context);
      const byName = new Map(tags.map((tag) => [compactText(tag.name), tag]));
      const pattern = new RegExp(
        from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        'gi',
      );
      const source = ids.map((id) => context.draft.widget(id));
      const idMap = new Map(source.map((widget) => [widget.id!, randomUUID()]));
      const unmatched: string[] = [];
      const clones = source.map((widget) => {
        const copy = structuredClone(widget);
        copy.id = idMap.get(widget.id!);
        copy.name = widget.name.replace(pattern, to);
        if (copy.parentWidgetId && idMap.has(copy.parentWidgetId))
          copy.parentWidgetId = idMap.get(copy.parentWidgetId);
        // Positions are absolute: children move with their copied parent.
        copy.position = {
          ...copy.position,
          x: (copy.position?.x ?? 0) + dx,
          y: (copy.position?.y ?? 0) + dy,
        };
        if (copy.config)
          copy.config = JSON.parse(
            JSON.stringify(copy.config).replace(
              pattern,
              to.replace(/"/g, '\\"'),
            ),
          ) as Record<string, unknown>;
        copy.bindings = context.explicitTags
          ? []
          : (copy.bindings ?? []).flatMap((binding) => {
              const tag = tags.find((item) => item.id === binding.tagId);
              const target = tag
                ? byName.get(compactText(tag.name.replace(pattern, to)))
                : undefined;
              if (target && target.id !== binding.tagId)
                return [{ ...binding, id: undefined, tagId: target.id }];
              unmatched.push(`${copy.name}.${binding.property}`);
              return [];
            });
        copy.actions = (copy.actions ?? []).map((action) => ({
          ...action,
          id: undefined,
        }));
        return copy;
      });
      const newIds = context.draft.addWidgets(clones);
      return context.explicitTags
        ? { ids: newIds }
        : { ids: newIds, unmatchedBindings: unmatched };
    },
  },
  {
    name: 'get_screen_widgets',
    kind: 'read',
    description:
      'Widgets of ANOTHER saved screen of the project in short form (screen = id or name from list_screens), to pick what copy_from_screen copies.',
    args: '{screen,limit?}',
    async run(args, context) {
      const limit = optLimit(args, 'limit', 300) ?? 150;
      const { screen, widgets } = await otherScreenWidgets(
        context,
        reqString(args, 'screen', 200),
      );
      return {
        screen: screen.name,
        widgetCount: widgets.length,
        widgets: widgets.slice(0, limit).map(summarizeWidget),
        ...(widgets.length > limit
          ? { truncated: widgets.length - limit }
          : {}),
      };
    },
  },
  {
    name: 'copy_from_screen',
    kind: 'propose',
    description:
      'Copy widgets of another saved screen (header, sidebar, menu...) into this one at the same position, with their children, bindings and actions (navigation included). ids = widget ids or exact names from get_screen_widgets; none = every widget.',
    args: '{screen,ids?,dx?,dy?}',
    async run(args, context) {
      const { screen, widgets } = await otherScreenWidgets(
        context,
        reqString(args, 'screen', 200),
      );
      const refs = stringList(args, 'ids', 200);
      const dx = optNumber(args, 'dx') ?? 0;
      const dy = optNumber(args, 'dy') ?? 0;
      const picked = new Set<string>();
      for (const ref of refs) {
        const matches = widgets.filter(
          (widget) => widget.id === ref || widget.name === ref,
        );
        if (!matches.length)
          throw new BadRequestException(
            `Màn hình "${screen.name}" không có widget "${ref}". Dùng get_screen_widgets.`,
          );
        for (const widget of matches) picked.add(widget.id!);
      }
      // Children go with their parent.
      let grew = true;
      while (grew) {
        grew = false;
        for (const widget of widgets)
          if (
            (!refs.length ||
              (widget.parentWidgetId && picked.has(widget.parentWidgetId))) &&
            !picked.has(widget.id!)
          ) {
            picked.add(widget.id!);
            grew = true;
          }
      }
      const source = widgets.filter((widget) => picked.has(widget.id!));
      if (context.draft.widgets.length + source.length > WIDGET_LIMIT)
        throw new BadRequestException(`Tối đa ${WIDGET_LIMIT} widget.`);
      const idMap = new Map(source.map((widget) => [widget.id!, randomUUID()]));
      const copies = source.map((widget) => {
        const copy = structuredClone(widget);
        copy.id = idMap.get(widget.id!);
        copy.parentWidgetId = copy.parentWidgetId
          ? (idMap.get(copy.parentWidgetId) ?? null)
          : null;
        const { zIndex: _zIndex, ...position } = copy.position ?? {};
        copy.position = {
          ...position,
          x: (position.x ?? 0) + dx,
          y: (position.y ?? 0) + dy,
        };
        copy.bindings = (copy.bindings ?? []).map((binding) => ({
          ...binding,
          id: undefined,
        }));
        copy.actions = (copy.actions ?? []).map((action) => ({
          ...action,
          id: undefined,
        }));
        return copy;
      });
      const ids = context.draft.addWidgets(copies);
      return {
        from: screen.name,
        copied: copies.length,
        ids,
        topLevel: copies
          .filter((widget) => !widget.parentWidgetId)
          .map((widget) => `${widget.name} (${widget.id})`),
      };
    },
  },
];
