import { IMPORT_WEB_DESIGN_TOOL } from '../web-import/tool';
import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '../../../database/prisma.service';
import { AgentDraft } from './agent-draft';
import { screenName } from './agent-tool-data';
import { widgetRoles } from './agent-tool-widgets';
import type { AgentTool, AgentToolContext } from './agent-tool.types';
import { ACTION_TOOLS } from './action-tools';
import { BINDING_TOOLS } from './binding-tools';
import { COMPOSE_TOOLS } from './compose-tools';
import { type AgentDatabase } from './data-table';
import { type AgentTranslator } from './glossary';
import { BUILD_LAYOUT_TOOL } from './layout-tree-tool';
import {
  MODEL_GENERATE_TOOLS,
  type ModelGenerator,
} from './model-generate-tools';
import { MODEL_JOINT_TOOLS, type ModelJointsLookup } from './model-joint-tools';
import { MODEL_LAYOUT_TOOLS, type ModelLibrary } from './model-layout-tools';
import { MODEL_PART_TOOLS, type ModelPartsLookup } from './model-part-tools';
import { projectTags } from './project-tags';
import { RENDER_PREVIEW_TOOL } from './render-preview';
import { READ_TOOLS } from './read-tools';
import { SECTION_TEMPLATE_TOOLS } from './section-templates';
import { SCREEN_DATA_TOOLS } from './screen-data-tools';
import { SCREEN_SWITCH_TOOLS } from './screen-switch-tools';
import { TAG_ADMIN_TOOL_LIST } from './tag-admin-tools';
import { THEME_TOOLS } from './theme-tools';
import { asArgs } from './tool-args';
import { WIDGET_EDIT_TOOLS } from './widget-edit-tools';

export type {
  AgentTool,
  AgentToolContext,
  AgentToolKind,
  BrowsedNode,
} from './agent-tool.types';
export { projectTags, screenName, widgetRoles };

const tools: AgentTool[] = [
  IMPORT_WEB_DESIGN_TOOL,
  ...READ_TOOLS,
  RENDER_PREVIEW_TOOL,
  BUILD_LAYOUT_TOOL,
  ...WIDGET_EDIT_TOOLS,
  ...THEME_TOOLS,
  ...BINDING_TOOLS,
  ...ACTION_TOOLS,
  ...SCREEN_DATA_TOOLS,
  ...SCREEN_SWITCH_TOOLS,
  ...COMPOSE_TOOLS,
  ...SECTION_TEMPLATE_TOOLS,
  ...TAG_ADMIN_TOOL_LIST,
];
tools.push(...MODEL_PART_TOOLS);
tools.push(...MODEL_JOINT_TOOLS);
tools.push(...MODEL_LAYOUT_TOOLS);
tools.push(...MODEL_GENERATE_TOOLS);

export const AGENT_TOOLS: ReadonlyMap<string, AgentTool> = new Map(
  tools.map((tool) => [tool.name, tool]),
);

/**
 * Tools that guess bindings or change project tags; off in chat, where tags
 * are bound only as the user names them.
 */
export const TAG_ADMIN_TOOLS: ReadonlySet<string> = new Set([
  'list_datasources',
  'match_tags',
  'find_tag_issues',
  'browse_datasource',
  'auto_bind',
  'create_tags',
  'import_from_datasource',
  'update_tags',
  'rename_tags',
  'delete_tags',
]);

/** Tools offered to the model: tag admin tools are off in chat, `hidden` ones are left out. */
export function offeredTools(
  options: { explicitTags?: boolean; hidden?: ReadonlySet<string> } = {},
) {
  return tools.filter(
    (tool) =>
      (!options.explicitTags || !TAG_ADMIN_TOOLS.has(tool.name)) &&
      !options.hidden?.has(tool.name),
  );
}

/** Tool list for the system prompt. */
export function describeTools(
  options: { explicitTags?: boolean; hidden?: ReadonlySet<string> } = {},
) {
  return offeredTools(options)
    .map(
      (tool) =>
        `${tool.name}${tool.kind === 'read' ? '*' : ''} ${tool.args} ${tool.description}`,
    )
    .join('\n');
}

/** Names models invent for existing tools. */
const TOOL_ALIASES: Record<string, string> = {
  search_widgets: 'read_widgets',
  find_widgets: 'read_widgets',
  get_widgets: 'read_widgets',
  get_widget: 'read_widgets',
  list_widgets: 'get_screen_summary',
  get_screen: 'get_screen_summary',
  screen_summary: 'get_screen_summary',
  list_widget_types: 'get_widget_catalog',
  search_symbols: 'search_scada_symbols',
  scada_symbols: 'search_scada_symbols',
  list_scada_symbols: 'search_scada_symbols',
  get_widget_types: 'get_widget_catalog',
  widget_catalog: 'get_widget_catalog',
  get_widget_type: 'inspect_widget_type',
  find_tags: 'search_tags',
  list_tags: 'search_tags',
  get_tags: 'inspect_tags',
  delete_widgets: 'remove_widgets',
  change_theme: 'recolor_screen',
  set_theme: 'recolor_screen',
  recolor: 'recolor_screen',
  switch_screen: 'open_screen',
  edit_screen: 'open_screen',
  goto_screen: 'open_screen',
  set_actions: 'set_widget_actions',
  widget_actions: 'set_widget_actions',
  add_action: 'set_widget_actions',
  add_actions: 'set_widget_actions',
  update_screen: 'set_screen',
};

/** Tool for a name, accepting known aliases, case and singular/plural slips. */
export function resolveToolName(name: string): string | undefined {
  const key = name
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  const alias = TOOL_ALIASES[key] ?? key;
  for (const candidate of [alias, `${alias}s`, alias.replace(/s$/, '')])
    if (AGENT_TOOLS.has(candidate)) return candidate;
  return undefined;
}

export async function runTool(
  name: string,
  rawArgs: unknown,
  context: AgentToolContext,
) {
  const resolved = resolveToolName(name) ?? '';
  if (context.explicitTags && TAG_ADMIN_TOOLS.has(resolved))
    throw new BadRequestException(
      `Công cụ "${resolved}" đã tắt: chỉ gắn tag người dùng nêu tên (bind_tags, set_chart_series); không đoán tag, không tạo/sửa/xóa tag.`,
    );
  const tool = AGENT_TOOLS.get(resolved);
  if (!tool)
    throw new BadRequestException(
      `Không có công cụ "${name}". Công cụ có: ${[...AGENT_TOOLS.keys()].filter((key) => !context.explicitTags || !TAG_ADMIN_TOOLS.has(key)).join(', ')}. "final", "answer" và "ask" là action, không phải công cụ.`,
    );
  const result = await tool.run(asArgs(rawArgs), context);
  // Containers with auto layout place their children, so the next tool and
  // the proposal see the geometry the editor will show.
  if (tool.kind === 'propose') context.draft.relayout();
  return result;
}

export function createToolContext(
  prisma: PrismaService,
  draft: AgentDraft,
  options: {
    selection?: string[];
    browse?: AgentToolContext['browse'];
    database?: AgentDatabase;
    translate?: AgentTranslator;
    explicitTags?: boolean;
    modelParts?: ModelPartsLookup;
    modelJoints?: ModelJointsLookup;
    modelLibrary?: ModelLibrary;
    generateModel?: ModelGenerator;
    loadScreen?: AgentToolContext['loadScreen'];
  } = {},
): AgentToolContext {
  const cache = new Map<string, unknown>();
  const known = new Set(draft.widgets.map((widget) => widget.id));
  return {
    prisma,
    draft,
    selection: (options.selection ?? []).filter((id) => known.has(id)),
    browse: options.browse,
    database: options.database,
    translate: options.translate,
    cache,
    explicitTags: options.explicitTags,
    modelParts: options.modelParts,
    modelJoints: options.modelJoints,
    modelLibrary: options.modelLibrary,
    generateModel: options.generateModel,
    loadScreen: options.loadScreen,
  };
}
