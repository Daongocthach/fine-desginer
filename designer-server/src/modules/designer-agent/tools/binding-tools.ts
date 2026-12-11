import { BadRequestException } from '@nestjs/common';
import { AgentDraft } from './agent-draft';
import {
  CHART_TYPES,
  SERIES_COLORS,
  bindableOf,
  definitions,
  findScreen,
  isClickNavigation,
  isSeriesProperty,
  projectScreens,
  restrictsBindings,
  upper,
} from './agent-tool-data';
import type { AgentTool } from './agent-tool.types';
import {
  applyPartMotionStyle,
  bindingTransform,
  modelPartBinding,
  partMotionStyle,
} from './model-part-tools';
import {
  objectBindingError,
  objectBindingProperty,
} from './model-object-bindings';
import { findTag, projectTags } from './project-tags';
import { isTextDecimals } from './text-value-template';
import {
  objectList,
  oneOf,
  optBoolean,
  optString,
  reqString,
  type ToolArgs,
} from './tool-args';

/** `decimals` of a TEXT reading (`fixed:<n>` of its text template); other bindings refuse it. */
function textDecimals(
  item: ToolArgs,
  type: string,
  property: string,
  mode: string,
): number | undefined {
  if (item.decimals === undefined || item.decimals === null) return undefined;
  if (type.toUpperCase() !== 'TEXT' || property !== 'text' || mode !== 'READ')
    throw new BadRequestException(
      '"decimals" chỉ dùng khi gắn tag đọc vào TEXT (property text); widget khác đặt config.decimals qua update_widgets.',
    );
  if (!isTextDecimals(item.decimals))
    throw new BadRequestException(
      '"decimals" phải là số nguyên từ 0 đến 10.',
    );
  if (Array.isArray(item.rules) && item.rules.length)
    throw new BadRequestException(
      '"decimals" không đi cùng "rules": bảng giá trị so khớp giá trị gốc của tag.',
    );
  return item.decimals;
}

/** Tools that bind tags, chart series and navigation. */
export const BINDING_TOOLS: AgentTool[] = [
  {
    name: 'bind_tags',
    kind: 'propose',
    description:
      'Bind tags to widget properties (PROGRESS_BAR value, ...). TEXT text is stored as a text template fed by the tag (current style; no legacy text binding is created). Property must be bindable for the widget type; tag = tag id or exact tag name. Charts use set_chart_series. MODEL_3D parts (incl. motion): part=key|name from inspect_model_parts, property color|visible|angle|spin|move (move = travel in % of model size), axis? x|y|z|[x,y,z], motionTime? s. MODEL_3D scene objects (config.objects): object=<objectId>, property color|visible|blink|speed or a key of the object signals (generated equipment: motions, level 0-100, lamps), or property "obj_<objectId>_<key>". rules map values (e.g. [{op:"==",value:true,result:"#16a34a"}]). TEXT decimals? 0-10 = decimal places of the reading (adds fixed:<n> to the template; without it numbers show 2 decimals; not with rules). mode READ by default; WRITE/TWO_WAY only when asked.',
    args: '{bindings:[{widgetId,property,tag,part?,object?,axis?,motionTime?,mode?,rules?,defaultResult?,decimals?}]}',
    async run(args, context) {
      const items = objectList(args, 'bindings', 200);
      const tags = await projectTags(context);
      const catalog = new Map(
        (await definitions(context)).map((item) => [item.type, item]),
      );
      // Check every item first so one reply can fix all mistakes and nothing is half applied.
      const valid: Required<Parameters<AgentDraft['bind']>>[] = [];
      const motions: Parameters<typeof applyPartMotionStyle>[] = [];
      const errors: string[] = [];
      for (const [index, item] of items.entries()) {
        try {
          const widget = context.draft.widget(reqString(item, 'widgetId', 200));
          const tagId = findTag(
            tags,
            optString(item, 'tag', 200) ?? reqString(item, 'tagId', 200),
            'tag',
          ).id;
          if (CHART_TYPES.has(widget.type.toUpperCase()))
            throw new BadRequestException(
              `${widget.name} là biểu đồ: dùng set_chart_series.`,
            );
          const definition = catalog.get(widget.type.toUpperCase());
          const bindable = bindableOf(definition);
          const requested = reqString(item, 'property', 100);
          const model3d = widget.type.toUpperCase() === 'MODEL_3D';
          const objectProperty = model3d
            ? objectBindingProperty(optString(item, 'object', 60), requested)
            : undefined;
          if (objectProperty) {
            const error = objectBindingError(widget.config, objectProperty);
            if (error) throw new BadRequestException(error);
          }
          const partProperty =
            model3d &&
            !objectProperty &&
            (item.part !== undefined || requested.toLowerCase() !== 'visible')
              ? await modelPartBinding(context, widget, item)
              : undefined;
          const property =
            objectProperty ??
            partProperty ??
            bindable.find(
              (name) => name.toLowerCase() === requested.toLowerCase(),
            ) ??
            requested;
          if (
            !partProperty &&
            !objectProperty &&
            restrictsBindings(definition) &&
            !bindable.includes(property)
          )
            throw new BadRequestException(
              bindable.length
                ? `${widget.type} không gắn được "${requested}"; chỉ gắn được ${bindable.join(', ')}.`
                : `${widget.type} không có thuộc tính gắn tag; cấu hình qua config (xem inspect_widget_type).`,
            );
          if (
            widget.type.toUpperCase() === 'TEXT' &&
            property === 'text' &&
            Array.isArray(bindingTransform(item).rules) &&
            (bindingTransform(item).rules as { op: string }[]).some(
              (rule) => rule.op !== '==',
            )
          )
            throw new BadRequestException(
              `${widget.name} (TEXT) chỉ đổi giá trị bằng luật "==" (bảng giá trị).`,
            );
          const mode = oneOf(
            item,
            'mode',
            ['READ', 'WRITE', 'TWO_WAY'] as const,
            'READ',
          );
          const decimals = textDecimals(item, widget.type, property, mode);
          valid.push([
            widget.id!,
            property,
            tagId,
            mode,
            {
              ...bindingTransform(item),
              ...(decimals === undefined ? {} : { decimals }),
            },
          ]);
          if (partProperty)
            motions.push([widget, partProperty, partMotionStyle(item)]);
        } catch (error) {
          if (!(error instanceof BadRequestException)) throw error;
          errors.push(`bindings[${index}]: ${error.message}`);
        }
      }
      if (errors.length)
        throw new BadRequestException(
          `${errors.join(' ')} Không gắn mục nào; sửa rồi gửi lại cả danh sách.`,
        );
      for (const binding of valid) context.draft.bind(...binding);
      for (const motion of motions) applyPartMotionStyle(...motion);
      return { bound: items.length };
    },
  },
  {
    name: 'unbind_tags',
    kind: 'propose',
    description: 'Remove one binding, or all of a widget without property.',
    args: '{bindings:[{widgetId,property?}]}',
    async run(args, context) {
      const items = objectList(args, 'bindings', 200);
      for (const item of items)
        context.draft.unbind(
          reqString(item, 'widgetId', 100),
          optString(item, 'property', 100),
        );
      return { unbound: items.length };
    },
  },
  {
    name: 'set_chart_series',
    kind: 'propose',
    description:
      'Set the data of a chart (REALTIME_TREND line, CHART bar, AREA_CHART, PIE_CHART/DONUT_CHART slices, SCATTER_CHART): one series per tag in order, replacing its series. The legend shows each series name (default: the tag name). tag = tag id or exact name; SCATTER_CHART series take xTag and yTag instead.',
    args: '{widgetId,series:[{tag?,xTag?,yTag?,name?,color?}],showLegend?}',
    async run(args, context) {
      const widget = context.draft.widget(reqString(args, 'widgetId', 200));
      const type = widget.type.toUpperCase();
      if (!CHART_TYPES.has(type))
        throw new BadRequestException(
          `${widget.name} (${type}) không phải biểu đồ; dùng bind_tags.`,
        );
      const items = objectList(args, 'series', 20);
      if (!items.length) throw new BadRequestException('"series" trống.');
      const tags = await projectTags(context);
      const scatter = type === 'SCATTER_CHART';
      const series: Record<string, unknown>[] = [];
      const bindings: { property: string; tagId: string }[] = [];
      const errors: string[] = [];
      items.forEach((item, index) => {
        const label = `series[${index}]`;
        try {
          const id = `series_${index + 1}`;
          const color =
            optString(item, 'color', 50) ??
            SERIES_COLORS[index % SERIES_COLORS.length];
          if (scatter) {
            const x = findTag(tags, reqString(item, 'xTag', 200), label);
            const y = findTag(tags, reqString(item, 'yTag', 200), label);
            series.push({
              id,
              name: optString(item, 'name', 100) ?? y.name,
              color,
              xTagId: x.id,
              yTagId: y.id,
              visible: true,
            });
            bindings.push(
              { property: `${id}_x`, tagId: x.id },
              { property: `${id}_y`, tagId: y.id },
            );
            return;
          }
          const tag = findTag(
            tags,
            optString(item, 'tag', 200) ?? reqString(item, 'tagId', 200),
            label,
          );
          series.push({
            id,
            name: optString(item, 'name', 100) ?? tag.name,
            color,
            tagId: tag.id,
            visible: true,
            lineStyle: 'solid',
          });
          bindings.push({ property: id, tagId: tag.id });
          // The first series is mirrored to "value" as the editor does (syncSeriesBindings).
          if (index === 0) bindings.push({ property: 'value', tagId: tag.id });
        } catch (error) {
          if (!(error instanceof BadRequestException)) throw error;
          errors.push(error.message);
        }
      });
      if (errors.length)
        throw new BadRequestException(
          `${errors.join(' ')} Chưa đổi series nào.`,
        );
      widget.bindings = [
        ...(widget.bindings ?? []).filter(
          (binding) => !isSeriesProperty(binding.property),
        ),
        ...bindings.map((binding) => ({
          ...binding,
          bindingType: 'READ' as const,
          config: {},
        })),
      ];
      const showLegend = optBoolean(args, 'showLegend');
      widget.config = {
        ...(widget.config ?? {}),
        series,
        ...(showLegend !== undefined ? { showLegend } : {}),
      };
      return {
        widget: widget.name,
        series: series.map((item) => item.name),
      };
    },
  },
  {
    name: 'set_navigation',
    kind: 'propose',
    description:
      'Clicking the widget opens a screen. screen = id or name from list_screens/create_screen; null removes the link. A POPUP screen gets a CLICK OPEN_POPUP action; a PAGE screen gets NAVIGATE_SCREEN (NAVIGATION_BUTTON uses targetScreenId). For a dialog, create_screen with type POPUP then link a BUTTON here.',
    args: '{links:[{widgetId,screen}]}',
    async run(args, context) {
      const items = objectList(args, 'links', 100);
      const screens = await projectScreens(context);
      const catalog = new Map(
        (await definitions(context)).map((item) => [item.type, item]),
      );
      // Checked first so nothing is half applied.
      const planned = items.map((item, index) => {
        const label = `links[${index}]`;
        const widget = context.draft.widget(reqString(item, 'widgetId', 200));
        const type = widget.type.toUpperCase();
        const target =
          item.screen === null
            ? null
            : findScreen(screens, reqString(item, 'screen', 200), label);
        if (target?.type === 'POPUP' && type === 'NAVIGATION_BUTTON')
          throw new BadRequestException(
            `${label}: dùng BUTTON với OPEN_POPUP cho màn hình popup.`,
          );
        if (
          target &&
          (type !== 'NAVIGATION_BUTTON' || target.type === 'POPUP')
        ) {
          const actionType =
            target.type === 'POPUP' ? 'OPEN_POPUP' : 'NAVIGATE_SCREEN';
          const schema = catalog.get(type)?.propertySchema as
            { actions?: unknown } | undefined;
          if (
            Array.isArray(schema?.actions) &&
            !schema.actions.some((action) => upper(action) === actionType)
          )
            throw new BadRequestException(
              `${label}: ${type} không có hành động mở màn hình.`,
            );
        }
        return { widget, type, target };
      });
      for (const { widget, type, target } of planned) {
        if (type === 'NAVIGATION_BUTTON' && target?.type !== 'POPUP') {
          widget.config = {
            ...(widget.config ?? {}),
            targetScreenId: target?.id ?? '',
          };
          continue;
        }
        const actions = (widget.actions ?? []).filter(
          (action) =>
            !isClickNavigation(action) &&
            !(
              upper(action.event) === 'CLICK' &&
              upper(action.action) === 'OPEN_POPUP'
            ),
        );
        if (target)
          actions.push({
            event: 'CLICK',
            action: target.type === 'POPUP' ? 'OPEN_POPUP' : 'NAVIGATE_SCREEN',
            target: target.id,
            config: {},
            sortOrder: actions.filter(
              (action) => upper(action.event) === 'CLICK',
            ).length,
          });
        widget.actions = actions;
      }
      return {
        linked: planned.map(
          ({ widget, target }) => `${widget.name} → ${target?.name ?? '∅'}`,
        ),
      };
    },
  },
];
