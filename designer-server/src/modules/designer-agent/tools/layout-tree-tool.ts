import { BadRequestException } from '@nestjs/common';
import { WIDGET_LIMIT, paletteDefinitions } from './agent-tool-data';
import type { AgentTool, AgentToolContext } from './agent-tool.types';
import { contentRect, readAutoLayout } from './auto-layout';
import type { Rect } from './auto-layout-config';
import { BINDING_TOOLS } from './binding-tools';
import { compileLayout, type CompiledLayout } from './layout-tree';
import { parseLayoutTree } from './layout-tree-parse';
import { findTag, projectTags } from './project-tags';
import { optNumber, optRecord, optString } from './tool-args';

/** Prompt lines teaching the layout tree; build_layout is the default way to build. */
export const LAYOUT_TREE_GUIDE = [
  '- Building a screen or a new area: use build_layout with ONE tree; never place widgets by x/y. The compiler sizes, aligns and nests everything (PANEL + auto layout) in the project theme, so the result stays editable.',
  '- Tree nodes: {kind, children?, width?, height?, ...}. Containers: column, row, grid (columns:n, child span), card (title, icon; direction "row" or columns:n inside). Content: title{text}, text{text}, label{text}, value{value,unit,tag}, metric{label,value,unit,status,tag} (KPI), status{text,state:ok|warn|fault|off|info}, button{text,icon,screen}, nav{text,icon,screen}, trend{tags}, chart{chart:bar|pie|donut|area,tags}, gauge{value,min,max,unit,style,tag}, level{value,unit,orientation,tag}, table, alarms, datetime, language, image{src}, symbol{symbol}, divider, widget{widget:"TYPE",config} for any other catalog type. Any node takes config:{native keys} to override.',
  '- Sizes: width/height in px, "fill" (share the spare space) or "auto". Columns stack top-down; rows split the width (fill items share it, grow weights it); give charts/tables height:"fill" in the main column to use the rest of the screen. Typical screen: column[ row header (title + datetime, justify "between"), grid of metric cards, row[card trend (grow 2), card alarms] ]. tags only with names the user gave.',
  '- The tool answers with each widget id/name and errors naming the node that does not fit ("root.children[1]: row too narrow"): shrink that node and call again. Then refine single widgets with update_widgets.',
].join('\n');

function region(args: Record<string, unknown>, context: AgentToolContext): {
  rect: Rect;
  parentId?: string;
} {
  const screen = context.draft.screen;
  const parentRef = optString(args, 'parent', 200);
  if (parentRef) {
    const parent = context.draft.widget(parentRef);
    const layout = readAutoLayout(parent.config);
    const box = parent.position as Rect;
    const inner = layout ? contentRect(box, layout) : box;
    const rect = optRecord(args, 'region');
    return {
      parentId: parent.id!,
      rect: rect ? { ...inner, height: optNumber(rect, 'height', { min: 1 }) ?? inner.height } : inner,
    };
  }
  const raw = optRecord(args, 'region');
  if (raw) {
    const value = (key: string, min = 0) => {
      const number = optNumber(raw, key, { min });
      if (number === undefined) throw new BadRequestException(`region.${key} is required.`);
      return number;
    };
    const rect = { x: value('x'), y: value('y'), width: value('width', 40), height: value('height', 40) };
    if (rect.x + rect.width > screen.width + 0.5 || rect.y + rect.height > screen.height + 0.5)
      throw new BadRequestException(`region leaves the ${screen.width}×${screen.height} screen.`);
    return { rect };
  }
  const occupied = context.draft.widgets.filter((widget) => !widget.parentWidgetId && widget.visible !== false);
  if (occupied.length)
    throw new BadRequestException(
      'The screen already has widgets: pass region (a free area), parent (an existing container id) or remove_widgets first.',
    );
  const margin = optNumber(args, 'margin', { min: 0, max: 120 }) ?? 24;
  return {
    rect: {
      x: margin,
      y: margin,
      width: screen.width - margin * 2,
      height: screen.height - margin * 2,
    },
  };
}

async function checkTags(compiled: CompiledLayout, context: AgentToolContext) {
  const names = [
    ...compiled.binds.map((bind) => bind.tag),
    ...compiled.series.flatMap((item) => item.tags),
  ];
  if (!names.length) return;
  const tags = await projectTags(context);
  const errors: string[] = [];
  for (const name of new Set(names))
    try {
      findTag(tags, name, 'tag');
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  if (errors.length) throw new BadRequestException(errors.join(' '));
}

const bindingTool = (name: string) => BINDING_TOOLS.find((tool) => tool.name === name)!;

/** Binds tags, chart series and screen links of the compiled widgets. */
async function connect(compiled: CompiledLayout, context: AgentToolContext) {
  if (compiled.binds.length)
    await bindingTool('bind_tags').run(
      {
        bindings: compiled.binds.map(({ widgetId, property, tag }) => ({ widgetId, property, tag })),
      },
      context,
    );
  for (const bind of compiled.binds) {
    if (!bind.unit) continue;
    const config = context.draft.widget(bind.widgetId).config ?? {};
    const template = config.textTemplate as { source?: string } | undefined;
    // The value template drops the static text; keep the unit after the value.
    if (template?.source) template.source = `${template.source} ${bind.unit}`;
  }
  for (const item of compiled.series)
    await bindingTool('set_chart_series').run(
      { widgetId: item.widgetId, series: item.tags.map((tag) => ({ tag })) },
      context,
    );
  if (compiled.links.length)
    await bindingTool('set_navigation').run({ links: compiled.links }, context);
}

export const BUILD_LAYOUT_TOOL: AgentTool = {
  name: 'build_layout',
  kind: 'propose',
  description:
    'Build a whole screen or area from a layout tree (see layout rules); the compiler computes every size and position. Default region: the whole empty screen with a 24px margin.',
  args: '{root:{kind,children?,...},region?:{x,y,width,height},parent?:containerId,margin?}',
  async run(args, context) {
    const root = parseLayoutTree(args.root ?? args.tree ?? args.layout);
    const target = region(args, context);
    const catalog = new Map((await paletteDefinitions(context)).map((item) => [item.type, item]));
    const names = new Set(context.draft.widgets.map((widget) => widget.name.toLowerCase()));
    const compiled = compileLayout(root, target.rect, {
      parentId: target.parentId,
      names,
      defaults: (type) => {
        const entry = catalog.get(type);
        return entry ? { width: entry.defaultWidth, height: entry.defaultHeight } : undefined;
      },
    });
    for (const widget of compiled.widgets)
      if (!catalog.has(widget.type))
        throw new BadRequestException(`${widget.name}: widget type ${widget.type} is not in the palette.`);
    if (context.draft.widgets.length + compiled.widgets.length > WIDGET_LIMIT)
      throw new BadRequestException(`Maximum ${WIDGET_LIMIT} widgets.`);
    await checkTags(compiled, context);
    const ids = context.draft.addWidgets(compiled.widgets);
    try {
      await connect(compiled, context);
    } catch (error) {
      context.draft.removeWidgets(ids);
      throw error;
    }
    return {
      rootId: ids[0],
      contentHeight: compiled.contentHeight,
      regionHeight: Math.round(target.rect.height),
      widgets: compiled.widgets.map((widget) => ({ id: widget.id, name: widget.name, type: widget.type })),
    };
  },
};
