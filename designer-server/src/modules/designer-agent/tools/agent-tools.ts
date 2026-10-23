import { HTML_DESIGN_GUIDE, HTML_DESIGN_EXAMPLE } from './html-design';
import { ICON_DATA_PROPERTIES } from '../../../hmi-core/icon-bindings';
import {
  RETIRED_WIDGET_TYPES,
  migrateRetiredEquipment,
} from '../../../hmi-core/retired-equipment';
import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { PrismaService } from '../../../database/prisma.service';
import type { ScreenDesignWidgetDto } from '../../screens/dto/save-screen-design.dto';
import { AgentDraft, type DraftTag } from './agent-draft';
import {
  EQUIPMENT_KINDS,
  EQUIPMENT_TEMPLATES,
  buildEquipmentCard,
  type EquipmentKind,
} from './equipment-templates';
import { readAutoLayout } from './auto-layout';
import { absoluteChildPosition, hugContainers } from './fit-layout';
import {
  SCADA_SYMBOL_IDS,
  scadaSearchNotes,
  scadaSymbol,
  searchScadaSymbols,
} from './scada-library';
import {
  GAUGE_STYLES,
  PIPE_SHAPES,
  SCADA_CATALOG_HINT,
  type ScadaSymbolRow,
} from './scada-symbols';
import { LAYOUT_MODES, arrange, findFreeArea, type LayoutMode } from './layout';
import { lintScreen } from './screen-lint';
import {
  MAX_NEW_TERMS,
  planTranslation,
  type AgentTranslator,
} from './glossary';
import {
  GLOSSARY_MAX_TERMS,
  setValueAtPath,
} from '../../../common/localization/widget-localization';
import {
  DATA_TABLE_DEFAULT_MAX_ROWS,
  DATA_TABLE_MAX_ROWS,
  closeTables,
  dataTableConfig,
  findDatabaseTable,
  selectAllSql,
  tableLabel,
  type AgentDatabase,
} from './data-table';
import type { DatabaseType } from '../../database-connections/database-connections.constants';
import {
  SQL_GUARD_MESSAGES,
  checkReadOnlySql,
} from '../../database-connections/query/sql-guard';
import {
  WIDGET_PURPOSES,
  normalizeWidgetConfig,
  widgetConfigKeys,
} from './widget-config';
import {
  TAG_ROLES,
  TAG_ROLE_NAMES,
  compactText,
  isBoolType,
  isNumberType,
  matchRole,
  matchRoles,
  normalizeText,
  tagText,
  type TagRole,
} from './tag-roles';
import {
  asArgs,
  objectList,
  oneOf,
  optBoolean,
  optLimit,
  optNumber,
  optRecord,
  optString,
  reqString,
  stringList,
  type ToolArgs,
} from './tool-args';

export type AgentToolKind = 'read' | 'propose';

export interface BrowsedNode {
  nodeId: string;
  browseName: string;
  displayName: string;
  nodeClass: string;
  dataType: string | null;
  writable: boolean;
  hasChildren: boolean;
  path: string[];
}

export interface AgentToolContext {
  prisma: PrismaService;
  draft: AgentDraft;
  selection: string[];
  /** OPC UA browsing; absent when the datasource module is unavailable. */
  browse?: (
    datasourceId: string,
    nodeId?: string,
  ) => Promise<{ nodes: BrowsedNode[] }>;
  /** Project database schema and queries; absent when the module is unavailable. */
  database?: AgentDatabase;
  /** AI translation of glossary texts; absent when localization is unavailable. */
  translate?: AgentTranslator;
  /** Cache shared by the tools of one request. */
  cache: Map<string, unknown>;
  /**
   * Chat mode: tags are bound only where the user names them (bind_tags,
   * set_chart_series); guessed bindings and tag management are off.
   */
  explicitTags?: boolean;
}

export interface AgentTool {
  name: string;
  kind: AgentToolKind;
  /** One line for the model and the help text. */
  description: string;
  /** Argument signature shown to the model. */
  args: string;
  run(args: ToolArgs, context: AgentToolContext): Promise<unknown>;
}

const WIDGET_LIMIT = 1000;

/* ------------------------------------------------------------------ data */

interface CatalogEntry {
  type: string;
  name: string;
  category: string;
  description: string | null;
  defaultWidth: number;
  defaultHeight: number;
  defaultConfig: unknown;
  propertySchema: unknown;
}

async function definitions(context: AgentToolContext): Promise<CatalogEntry[]> {
  const key = 'definitions';
  if (!context.cache.has(key))
    context.cache.set(
      key,
      await context.prisma.widgetDefinition.findMany({
        where: {
          isActive: true,
          type: { notIn: [...RETIRED_WIDGET_TYPES] },
        },
        orderBy: [{ category: 'asc' }, { sortOrder: 'asc' }],
        select: {
          type: true,
          name: true,
          category: true,
          description: true,
          defaultWidth: true,
          defaultHeight: true,
          defaultConfig: true,
          propertySchema: true,
        },
      }),
    );
  return context.cache.get(key) as CatalogEntry[];
}

/** Whether the type declares its bindable properties; save validation then rejects any other one, even with an empty list. */
function restrictsBindings(
  definition: { propertySchema: unknown } | undefined,
) {
  const schema = definition?.propertySchema as
    { bindable?: unknown } | undefined;
  return Array.isArray(schema?.bindable);
}

function bindableOf(
  definition: { type?: string; propertySchema: unknown } | undefined,
): string[] {
  const schema = definition?.propertySchema as
    { bindable?: unknown } | undefined;
  const properties = Array.isArray(schema?.bindable)
    ? schema.bindable.filter((item): item is string => typeof item === 'string')
    : [];
  return definition?.type === 'ICON'
    ? [...new Set([...properties, ...ICON_DATA_PROPERTIES])]
    : properties;
}

/** What a catalog type is for: the built-in purpose, else the catalog description. */
function purposeOf(item: CatalogEntry): string | undefined {
  return WIDGET_PURPOSES[item.type] ?? (item.description || undefined);
}

/** Project tags as the draft sees them: stored ones, minus deleted, plus pending. */
export async function projectTags(
  context: AgentToolContext,
): Promise<DraftTag[]> {
  const key = 'tags';
  if (!context.cache.has(key))
    context.cache.set(
      key,
      await context.prisma.tag.findMany({
        where: { projectId: context.draft.screen.projectId },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          address: true,
          dataType: true,
          access: true,
          unit: true,
          config: true,
          datasourceId: true,
        },
      }),
    );
  const stored = context.cache.get(key) as DraftTag[];
  const deleted = context.draft.deletedTagIds();
  const updates = new Map(
    context.draft.tagOperations
      .filter((item) => item.type === 'UPDATE_TAG')
      .map((item) => [
        item.tagId,
        item.type === 'UPDATE_TAG' ? item.patch : {},
      ]),
  );
  return [
    ...stored
      .filter((tag) => !deleted.has(tag.id))
      .map((tag) =>
        updates.has(tag.id) ? { ...tag, ...updates.get(tag.id) } : tag,
      ),
    ...context.draft.pendingTags.values(),
  ];
}

/**
 * A tag by id or by the name the user gave (case, accents and separators
 * ignored). Never a guess: no match or several matches is an error.
 */
function findTag(tags: DraftTag[], ref: string, label: string): DraftTag {
  const byId = tags.find((tag) => tag.id === ref);
  if (byId) return byId;
  const exact = tags.filter((tag) => tag.name === ref.trim());
  if (exact.length === 1) return exact[0];
  const key = compactText(ref);
  const named = key ? tags.filter((tag) => compactText(tag.name) === key) : [];
  if (named.length === 1) return named[0];
  if (named.length > 1)
    throw new BadRequestException(
      `${label}: có ${named.length} tag khớp "${ref}": ${named
        .slice(0, 10)
        .map((tag) => tag.name)
        .join(', ')}. Hỏi người dùng tag nào.`,
    );
  const close = key
    ? tags
        .filter((tag) => compactText(tag.name).includes(key))
        .slice(0, 5)
        .map((tag) => tag.name)
    : [];
  throw new BadRequestException(
    `${label}: không có tag "${ref}".${close.length ? ` Tên gần giống: ${close.join(', ')}.` : ''} Hỏi người dùng; không tự chọn tag khác.`,
  );
}

interface ProjectScreen {
  id: string;
  name: string;
  type: string;
  pending?: boolean;
}

/** Project screens plus the ones this request creates. */
async function projectScreens(
  context: AgentToolContext,
): Promise<ProjectScreen[]> {
  const key = 'screens';
  if (!context.cache.has(key))
    context.cache.set(
      key,
      await context.prisma.screen.findMany({
        where: { projectId: context.draft.screen.projectId },
        select: { id: true, name: true, type: true },
        orderBy: { name: 'asc' },
      }),
    );
  return [
    ...(context.cache.get(key) as ProjectScreen[]),
    ...context.draft.screenOperations.map((item) => ({
      id: item.screenId,
      name: item.name,
      type: 'PAGE',
      pending: true,
    })),
  ];
}

/**
 * Name of a new screen: letters, digits and "_" only, not starting with a
 * digit ("Thống kê 2" → "Thong_ke_2", "2024 report" → "Screen_2024_report").
 */
export function screenName(value: string): string {
  const name = value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 100);
  return /^\d/.test(name) ? `Screen_${name}` : name;
}

function findScreen(screens: ProjectScreen[], ref: string, label: string) {
  const byId = screens.find((screen) => screen.id === ref);
  if (byId) return byId;
  const key = ref.trim().toLowerCase();
  const normalized = screenName(ref).toLowerCase();
  const named = screens.filter(
    (screen) =>
      screen.name.trim().toLowerCase() === key ||
      screenName(screen.name).toLowerCase() === normalized,
  );
  if (named.length === 1) return named[0];
  throw new BadRequestException(
    named.length
      ? `${label}: có ${named.length} màn hình tên "${ref}"; dùng id từ list_screens.`
      : `${label}: không có màn hình "${ref}". Màn hình có: ${screens
          .slice(0, 30)
          .map((screen) => screen.name)
          .join(
            ', ',
          )}. Chỉ tạo màn hình mới (create_screen) khi người dùng yêu cầu.`,
  );
}

/** Saved widgets of another screen of the project, in draft shape. */
async function otherScreenWidgets(context: AgentToolContext, ref: string) {
  const screens = (await projectScreens(context)).filter(
    (screen) => !screen.pending,
  );
  const screen = findScreen(screens, ref, 'screen');
  if (screen.id === context.draft.screen.id)
    throw new BadRequestException(
      'Đó là màn hình đang mở; dùng get_screen_summary/clone_and_remap.',
    );
  const key = `screen-widgets:${screen.id}`;
  if (!context.cache.has(key)) {
    const rows = await context.prisma.widget.findMany({
      where: { screenId: screen.id },
      include: { bindings: true, actions: true },
      orderBy: [{ zIndex: 'asc' }, { createdAt: 'asc' }],
    });
    context.cache.set(
      key,
      rows.map(
        (widget) =>
          ({
            id: widget.id,
            name: widget.name,
            type: widget.type,
            parentWidgetId: widget.parentWidgetId,
            position: {
              x: widget.x,
              y: widget.y,
              width: widget.width,
              height: widget.height,
              rotation: widget.rotation,
              zIndex: widget.zIndex,
            },
            visible: widget.visible,
            locked: widget.locked,
            config: (widget.config ?? {}) as Record<string, unknown>,
            bindings: widget.bindings.map((binding) => ({
              tagId: binding.tagId,
              property: binding.property,
              bindingType: binding.bindingType as 'READ' | 'WRITE' | 'TWO_WAY',
              config: (binding.config ?? {}) as Record<string, unknown>,
            })),
            actions: widget.actions.map((action) => ({
              event: action.event,
              action: action.action,
              target: action.target ?? undefined,
              config: (action.config ?? {}) as Record<string, unknown>,
              sortOrder: action.sortOrder,
            })),
          }) as ScreenDesignWidgetDto,
      ),
    );
  }
  return {
    screen,
    widgets: context.cache.get(key) as ScreenDesignWidgetDto[],
  };
}

interface DatabaseConnectionRow {
  id: string;
  name: string;
  type: string;
  databaseName: string;
}

async function databaseConnections(
  context: AgentToolContext,
): Promise<DatabaseConnectionRow[]> {
  const key = 'databaseConnections';
  if (!context.cache.has(key))
    context.cache.set(
      key,
      await context.prisma.projectDatabaseConnection.findMany({
        where: { projectId: context.draft.screen.projectId },
        select: { id: true, name: true, type: true, databaseName: true },
        orderBy: { name: 'asc' },
      }),
    );
  return context.cache.get(key) as DatabaseConnectionRow[];
}

/** A connection by id or name; the only one when none is named. */
function findConnection(
  connections: DatabaseConnectionRow[],
  ref: string | undefined,
): DatabaseConnectionRow {
  if (!connections.length)
    throw new BadRequestException(
      'Dự án chưa có kết nối database; người dùng thêm kết nối ở mục Database trước.',
    );
  if (!ref) {
    if (connections.length === 1) return connections[0];
    throw new BadRequestException(
      `Có ${connections.length} kết nối database: ${connections.map((item) => item.name).join(', ')}. Cho "connection" hoặc hỏi người dùng.`,
    );
  }
  const key = ref.trim().toLowerCase();
  const found = connections.find(
    (item) => item.id === ref || item.name.trim().toLowerCase() === key,
  );
  if (!found)
    throw new BadRequestException(
      `Không có kết nối database "${ref}". Kết nối có: ${connections.map((item) => item.name).join(', ')}.`,
    );
  return found;
}

async function databaseSchema(
  context: AgentToolContext,
  connection: DatabaseConnectionRow,
) {
  if (!context.database)
    throw new BadRequestException(
      'Không đọc được database trên máy chủ này; người dùng tự nhập SQL cho bảng.',
    );
  const key = `schema:${connection.id}`;
  if (!context.cache.has(key)) {
    const schema = await context.database.schema(connection.id);
    if (!schema.success)
      throw new BadRequestException(
        `Không đọc được schema của ${connection.name}: ${schema.message ?? 'lỗi kết nối'}.`,
      );
    context.cache.set(key, schema);
  }
  return context.cache.get(key) as Awaited<ReturnType<AgentDatabase['schema']>>;
}

/** Chart types whose data is a list of series, one tag each (chart-series.utils.ts). */
const CHART_TYPES = new Set([
  'CHART',
  'REALTIME_TREND',
  'AREA_CHART',
  'PIE_CHART',
  'DONUT_CHART',
  'SCATTER_CHART',
]);

/** DEFAULT_SERIES_COLORS of the web charts. */
const SERIES_COLORS = [
  '#2563eb',
  '#16a34a',
  '#f59e0b',
  '#dc2626',
  '#8b5cf6',
  '#06b6d4',
  '#ec4899',
  '#14b8a6',
];

/** Binding properties of chart series, current and legacy. */
function isSeriesProperty(property: string) {
  return (
    /^series(_[\w-]+)?$/.test(property) ||
    property === 'value' ||
    property === 'value2'
  );
}

function upper(value: unknown) {
  return String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
}

function isClickNavigation(action: {
  event?: string;
  action?: string;
  type?: string;
}) {
  return (
    upper(action.event) === 'CLICK' &&
    upper(action.action ?? action.type) === 'NAVIGATE_SCREEN'
  );
}

function compactTag(tag: DraftTag, pending: boolean) {
  return {
    id: tag.id,
    name: tag.name,
    dataType: tag.dataType,
    access: tag.access,
    ...(tag.unit ? { unit: tag.unit } : {}),
    ...(tag.address && tag.address !== tag.name
      ? { address: tag.address }
      : {}),
    ...(pending ? { pending: true } : {}),
  };
}

/** Tag ids bound or written anywhere in the project (stored screens). */
async function usedTagIds(context: AgentToolContext, ids?: string[]) {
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

function summarizeWidget(widget: ScreenDesignWidgetDto) {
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
  };
}

/** Types the editor shows as layers that hold children (layer-tree.utils.ts). */
const CONTAINER_TYPES = new Set([
  'GROUP',
  'FRAME',
  'PANEL',
  'CONTAINER',
  'POPUP',
]);

function isContainer(widget: ScreenDesignWidgetDto) {
  return (
    CONTAINER_TYPES.has(widget.type.toUpperCase()) ||
    Boolean(widget.config?.layer) ||
    Boolean(readAutoLayout(widget.config))
  );
}

function assertContainer(parent: ScreenDesignWidgetDto, label: string) {
  if (!isContainer(parent))
    throw new BadRequestException(
      `${label}: "${parent.name}" (${parent.type}) không chứa được widget con. Cha phải là PANEL, GROUP hoặc widget có autoLayout.`,
    );
}

/**
 * Checked `autoLayout`/`layoutItem` of a tool item, given at the top level or
 * inside its config.
 */
function layoutConfig(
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

function targetIds(args: ToolArgs, context: AgentToolContext, key = 'ids') {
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
function equipmentOf(widget: ScreenDesignWidgetDto) {
  return widget.name.split(/\s[-–:|]\s/)[0];
}

/**
 * The library symbol an ICON shows, rejecting ids that do not exist and pipe
 * shapes or gauge styles the renderer does not draw.
 */
function scadaSymbolOf(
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
const PIPE_SHAPE_SIZES = new Map(
  PIPE_SHAPES.map((pipe) => {
    const [width, height] = pipe.size.split('x').map(Number);
    return [pipe.shape, { width, height }];
  }),
);

/** Default frame of a flexible pipe ICON, or undefined for other widgets. */
function pipeFrame(type: string, config: Record<string, unknown>) {
  if (type.toUpperCase() !== 'ICON' || config.iconSet !== 'pipe') return;
  return PIPE_SHAPE_SIZES.get(
    typeof config.pipeShape === 'string' ? config.pipeShape : 'lr',
  );
}

/** Size keeping the symbol's aspect ratio when a side is not given. */
function symbolSize(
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

/* ------------------------------------------------------------------ tools */

const tools: AgentTool[] = [
  {
    name: 'get_screen_summary',
    kind: 'read',
    description:
      'All widgets in short form (the request already has the start of it).',
    args: '{limit?}',
    async run(args, context) {
      const limit = optLimit(args, 'limit', 300) ?? 150;
      const { draft } = context;
      const catalog = new Map(
        (await definitions(context)).map((item) => [item.type, item]),
      );
      const bindable = Object.fromEntries(
        [...new Set(draft.widgets.map((widget) => widget.type.toUpperCase()))]
          // An empty list means the type takes no bindings at all.
          .filter((type) => restrictsBindings(catalog.get(type)))
          .map((type) => [type, bindableOf(catalog.get(type))]),
      );
      return {
        screen: {
          width: draft.screen.width,
          height: draft.screen.height,
          background: draft.document.screen?.background,
        },
        widgetCount: draft.widgets.length,
        selection: context.selection,
        widgets: draft.widgets.slice(0, limit).map(summarizeWidget),
        ...(draft.widgets.length > limit
          ? { truncated: draft.widgets.length - limit }
          : {}),
        bindable,
      };
    },
  },
  {
    name: 'read_widgets',
    kind: 'read',
    description:
      'Full widgets (config, bindings with tag names, actions) by ids, type or name words.',
    args: '{ids?,type?,query?,limit?≤30}',
    async run(args, context) {
      const ids = new Set(stringList(args, 'ids', 100));
      const type = optString(args, 'type', 100)?.toUpperCase();
      const query = optString(args, 'query', 200);
      const limit = optLimit(args, 'limit', 30) ?? 20;
      const words = query ? normalizeText(query).split(' ') : [];
      const tags = new Map(
        (await projectTags(context)).map((tag) => [tag.id, tag.name]),
      );
      return context.draft.widgets
        .filter(
          (widget) =>
            (!ids.size || ids.has(widget.id!) || ids.has(widget.name)) &&
            (!type || widget.type.toUpperCase() === type) &&
            (!words.length ||
              words.every((word) => normalizeText(widget.name).includes(word))),
        )
        .slice(0, limit)
        .map(({ bindings, actions, ...widget }) => ({
          ...widget,
          ...(bindings?.length
            ? {
                bindings: bindings.map((binding) => ({
                  ...binding,
                  tagName: tags.get(binding.tagId) ?? '(không tồn tại)',
                })),
              }
            : {}),
          ...(actions?.length ? { actions } : {}),
        }));
    },
  },
  {
    name: 'get_html_design_guide',
    kind: 'read',
    description:
      'HTML/CSS authoring contract and offline dashboard starter. HTML is an additional design option alongside native widgets.',
    args: '{}',
    async run() {
      return { instructions: HTML_DESIGN_GUIDE, example: HTML_DESIGN_EXAMPLE };
    },
  },
  {
    name: 'get_widget_catalog',
    kind: 'read',
    description:
      'Every widget type with its use, default size and bindable properties (no bindable: any property). Call once before adding types not on the screen.',
    args: '{}',
    async run(_args, context) {
      return (await definitions(context)).map((item) => ({
        type: item.type,
        use: purposeOf(item),
        size: `${item.defaultWidth}x${item.defaultHeight}`,
        ...(restrictsBindings(item) ? { bindable: bindableOf(item) } : {}),
      }));
    },
  },
  {
    name: 'search_widget_types',
    kind: 'read',
    description:
      'Catalog widget types with default size and bindable properties.',
    args: '{query?,category?}',
    async run(args, context) {
      const query = optString(args, 'query', 200);
      const category = optString(args, 'category', 50)?.toUpperCase();
      const words = query ? normalizeText(query).split(' ') : [];
      return (await definitions(context))
        .filter(
          (item) =>
            (!category || item.category.toUpperCase() === category) &&
            (!words.length ||
              words.some((word) =>
                normalizeText(
                  `${item.type.replace(/_/g, ' ')} ${item.name} ${item.description ?? ''} ${WIDGET_PURPOSES[item.type] ?? ''}`,
                ).includes(word),
              )),
        )
        .map((item) => ({
          type: item.type,
          name: item.name,
          category: item.category,
          use: purposeOf(item),
          size: [item.defaultWidth, item.defaultHeight],
          bindable: bindableOf(item),
          ...(widgetConfigKeys(item.type)
            ? { configKeys: widgetConfigKeys(item.type) }
            : {}),
        }));
    },
  },
  {
    name: 'search_scada_symbols',
    kind: 'read',
    description: `Filter the SCADA drawing catalog by Vietnamese or English words; usually not needed, the whole catalog is: ${SCADA_CATALOG_HINT}`,
    args: '{query?,category?:"pumps"|"motors"|"valves"|"tanks",limit?}',
    async run(args) {
      const limit = optLimit(args, 'limit', 40) ?? 20;
      const query = optString(args, 'query', 200);
      const found = searchScadaSymbols(query, {
        category: optString(args, 'category', 50)?.toLowerCase(),
      });
      const notes = scadaSearchNotes(query);
      return {
        symbols: found.slice(0, limit).map((row) => ({
          id: row[0],
          title: row[1],
          category: row[2],
          size: `${row[4]}x${row[5]}`,
        })),
        ...(found.length > limit ? { more: found.length - limit } : {}),
        ...(notes.pipes ? { pipes: notes.pipes } : {}),
        ...(notes.gauge ? { gauge: notes.gauge } : {}),
      };
    },
  },
  {
    name: 'inspect_widget_type',
    kind: 'read',
    description: 'Default config and property schema of a widget type.',
    args: '{type}',
    async run(args, context) {
      const type = reqString(args, 'type', 100).toUpperCase();
      const found = (await definitions(context)).find(
        (item) => item.type === type,
      );
      if (!found)
        throw new BadRequestException(`Không có loại widget ${type}.`);
      const configKeys = widgetConfigKeys(type);
      return configKeys ? { ...found, configKeys } : found;
    },
  },
  {
    name: 'list_screens',
    kind: 'read',
    description:
      'Project screens (navigation targets), including ones create_screen adds.',
    args: '{}',
    async run(_args, context) {
      return (await projectScreens(context)).slice(0, 200);
    },
  },
  {
    name: 'list_datasources',
    kind: 'read',
    description: 'Data connections and their tag counts.',
    args: '{}',
    async run(_args, context) {
      const rows = await context.prisma.datasource.findMany({
        where: { projectId: context.draft.screen.projectId },
        select: {
          id: true,
          name: true,
          type: true,
          status: true,
          _count: { select: { tags: true } },
        },
        orderBy: { name: 'asc' },
      });
      return rows.map(({ _count, ...row }) => ({
        ...row,
        tagCount: _count.tags,
      }));
    },
  },
  {
    name: 'search_tags',
    kind: 'read',
    description:
      'Find tags by words (accents ignored), datasource or type; unused:true = not used anywhere. Empty result also lists the closest tags.',
    args: '{query?,datasourceId?,dataType?,unused?,page?,pageSize?≤50}',
    async run(args, context) {
      const query = optString(args, 'query', 200);
      const datasourceId = optString(args, 'datasourceId', 100);
      const dataType = optString(args, 'dataType', 50)?.toLowerCase();
      const unused = optBoolean(args, 'unused');
      const page = optNumber(args, 'page', { min: 1, max: 10000 }) ?? 1;
      const pageSize = optLimit(args, 'pageSize', 50) ?? 30;
      const words = query
        ? normalizeText(query).split(' ').filter(Boolean)
        : [];
      const used = unused ? await usedTagIds(context) : undefined;
      const scope = (await projectTags(context)).filter(
        (tag) =>
          (!datasourceId || tag.datasourceId === datasourceId) &&
          (!dataType || tag.dataType.toLowerCase().includes(dataType)) &&
          !used?.has(tag.id),
      );
      const hits = (tag: DraftTag) => {
        const text = normalizeText(tagText(tag));
        const compact = compactText(tagText(tag));
        return words.filter(
          (word) =>
            text.includes(word) || compact.includes(word.replace(/\s/g, '')),
        ).length;
      };
      const tags = words.length
        ? scope.filter((tag) => hits(tag) === words.length)
        : scope;
      const show = (list: DraftTag[]) =>
        list.map((tag) =>
          compactTag(tag, context.draft.pendingTags.has(tag.id)),
        );
      // Nothing matched every word: the closest tags save another search round.
      const closest =
        !tags.length && words.length > 1
          ? scope
              .map((tag) => ({ tag, score: hits(tag) }))
              .filter((item) => item.score > 0)
              .sort((left, right) => right.score - left.score)
              .slice(0, 10)
              .map((item) => item.tag)
          : [];
      return {
        total: tags.length,
        page,
        tags: show(tags.slice((page - 1) * pageSize, page * pageSize)),
        ...(closest.length ? { closest: show(closest) } : {}),
        ...(!tags.length && !closest.length
          ? {
              note: `Không có tag khớp trong ${scope.length} tag; đừng tìm lại với từ đồng nghĩa nếu danh sách tag đã có trong ngữ cảnh.`,
            }
          : {}),
      };
    },
  },
  {
    name: 'inspect_tags',
    kind: 'read',
    description: 'Tag details and where each tag is used.',
    args: '{ids[]}',
    async run(args, context) {
      const ids = stringList(args, 'ids', 50, true);
      const tags = (await projectTags(context)).filter((tag) =>
        ids.includes(tag.id),
      );
      const used = await usedTagIds(context, ids);
      return tags.map((tag) => ({
        ...tag,
        usedBy: (used.get(tag.id) ?? []).slice(0, 20),
      }));
    },
  },
  {
    name: 'match_tags',
    kind: 'read',
    description: `Best tags for each role of one equipment, even without a naming convention. Roles: ${TAG_ROLE_NAMES.join(', ')}.`,
    args: '{roles[],equipment?,candidates?≤5}',
    async run(args, context) {
      const roles = stringList(args, 'roles', 13, true);
      const invalid = roles.filter(
        (role) => !TAG_ROLE_NAMES.includes(role as TagRole),
      );
      if (invalid.length)
        throw new BadRequestException(
          `Vai trò không hợp lệ: ${invalid.join(', ')}.`,
        );
      const equipment = optString(args, 'equipment', 200);
      const candidates = optLimit(args, 'candidates', 5) ?? 3;
      return matchRoles(await projectTags(context), roles as TagRole[], {
        equipment,
        candidates,
      });
    },
  },
  {
    name: 'find_tag_issues',
    kind: 'read',
    description:
      'Unused, duplicate name/address, numeric without unit, broken bindings.',
    args: '{}',
    async run(_args, context) {
      const tags = await projectTags(context);
      const used = await usedTagIds(context);
      const unused = tags.filter((tag) => !used.has(tag.id));
      const groups = (key: (tag: DraftTag) => string) => {
        const map = new Map<string, DraftTag[]>();
        for (const tag of tags)
          map.set(key(tag), [...(map.get(key(tag)) ?? []), tag]);
        return [...map.values()]
          .filter((list) => list.length > 1)
          .map((list) =>
            list.map((tag) => ({
              id: tag.id,
              name: tag.name,
              address: tag.address,
            })),
          );
      };
      const ids = new Set(tags.map((tag) => tag.id));
      const broken = context.draft.widgets.flatMap((widget) =>
        (widget.bindings ?? [])
          .filter((binding) => !ids.has(binding.tagId))
          .map((binding) => ({
            widgetId: widget.id,
            widget: widget.name,
            property: binding.property,
          })),
      );
      const noUnit = tags.filter(
        (tag) =>
          isNumberType(tag.dataType) && !isBoolType(tag.dataType) && !tag.unit,
      );
      return {
        totalTags: tags.length,
        unused: {
          count: unused.length,
          sample: unused.slice(0, 30).map((tag) => compactTag(tag, false)),
        },
        duplicateNames: groups(
          (tag) => `${tag.datasourceId}:${normalizeText(tag.name)}`,
        ).slice(0, 20),
        duplicateAddresses: groups(
          (tag) => `${tag.datasourceId}:${tag.address.trim().toLowerCase()}`,
        ).slice(0, 20),
        numericWithoutUnit: {
          count: noUnit.length,
          sample: noUnit.slice(0, 20).map((tag) => tag.name),
        },
        brokenBindings: broken.slice(0, 30),
      };
    },
  },
  {
    name: 'browse_datasource',
    kind: 'read',
    description: 'Child nodes of an OPC UA node (default Objects).',
    args: '{datasourceId,nodeId?}',
    async run(args, context) {
      if (!context.browse)
        throw new BadRequestException(
          'Không duyệt được kết nối trên máy chủ này.',
        );
      const datasourceId = reqString(args, 'datasourceId', 100);
      const nodeId = optString(args, 'nodeId', 500);
      const result = await context.browse(datasourceId, nodeId);
      const nodes = result.nodes.slice(0, 100);
      const cache =
        (context.cache.get('nodes') as Map<string, BrowsedNode> | undefined) ??
        new Map();
      nodes.forEach((node) =>
        cache.set(`${datasourceId}|${node.nodeId}`, node),
      );
      context.cache.set('nodes', cache);
      return {
        total: result.nodes.length,
        nodes: nodes.map((node) => ({
          nodeId: node.nodeId,
          name: node.displayName || node.browseName,
          class: node.nodeClass,
          dataType: node.dataType,
          writable: node.writable,
          hasChildren: node.hasChildren,
          path: node.path.join('/'),
        })),
      };
    },
  },
  {
    name: 'lint_screen',
    kind: 'read',
    description:
      'Score 0-100 and layout/color/unit/binding issues of the draft.',
    args: '{}',
    async run(_args, context) {
      const report = lintScreen(context.draft.document, context.draft.screen, {
        bindings: !context.explicitTags,
      });
      return { ...report, issues: report.issues.slice(0, 40) };
    },
  },
  {
    name: 'list_templates',
    kind: 'read',
    description:
      'Equipment templates (SCADA icons for pump/motor/valve) and their tag roles.',
    args: '{}',
    async run() {
      return Object.values(EQUIPMENT_TEMPLATES);
    },
  },

  /* ---------------------------------------------------------- propose */
  {
    name: 'add_widgets',
    kind: 'propose',
    description:
      'Add catalog widgets as a layer tree (absolute px). A parent (PANEL/GROUP) comes before its children; children name it by parentWidgetId = an existing id or the ref of an earlier item. Containers with autoLayout place their children (x/y of those children are not needed). Returns new ids and ref→id.',
    args: '{widgets:[{ref?,type,name,x?,y?,width?,height?,config?,parentWidgetId?,autoLayout?:{mode:"flex"|"grid",direction?:"row"|"column",gap?,padding?,align?:"start"|"center"|"end"|"stretch",justify?:"start"|"center"|"end"|"between",wrap?,columns?:["1fr","240px"],rows?},layoutItem?:{width?:"fixed"|"fill",height?:"fixed"|"fill",grow?,columnSpan?,rowSpan?}}]}',
    async run(args, context) {
      const items = objectList(args, 'widgets', 100);
      const catalog = new Map(
        (await definitions(context)).map((item) => [item.type, item]),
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
      'Change name, position, size, zIndex, visible, config (merged), parent (parentWidgetId, null = screen) or autoLayout/layoutItem (same shape as add_widgets). Move loose widgets into a PANEL/GROUP to give a screen layers.',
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
    description: 'Set the screen background color.',
    args: '{background}',
    async run(args, context) {
      const background = reqString(args, 'background', 100);
      context.draft.document.screen = {
        ...context.draft.document.screen,
        background,
      };
      return { background };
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
  {
    name: 'bind_tags',
    kind: 'propose',
    description:
      'Bind tags to widget properties (TEXT text, NUMERIC_VALUE/PROGRESS_BAR value, ...); property must be bindable for the widget type; tag = tag id or exact tag name. Charts use set_chart_series. mode READ by default; WRITE/TWO_WAY only when asked.',
    args: '{bindings:[{widgetId,property,tag,mode?}]}',
    async run(args, context) {
      const items = objectList(args, 'bindings', 200);
      const tags = await projectTags(context);
      const catalog = new Map(
        (await definitions(context)).map((item) => [item.type, item]),
      );
      // Check every item first so one reply can fix all mistakes and nothing is half applied.
      const valid: Parameters<AgentDraft['bind']>[] = [];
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
          const property =
            bindable.find(
              (name) => name.toLowerCase() === requested.toLowerCase(),
            ) ?? requested;
          if (restrictsBindings(definition) && !bindable.includes(property))
            throw new BadRequestException(
              bindable.length
                ? `${widget.type} không gắn được "${requested}"; chỉ gắn được ${bindable.join(', ')}.`
                : `${widget.type} không có thuộc tính gắn tag; cấu hình qua config (xem inspect_widget_type).`,
            );
          const mode = oneOf(
            item,
            'mode',
            ['READ', 'WRITE', 'TWO_WAY'] as const,
            'READ',
          );
          valid.push([widget.id!, property, tagId, mode]);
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
      'Clicking the widget opens a screen. screen = id or name from list_screens/create_screen; null removes the link. NAVIGATION_BUTTON gets targetScreenId; other widgets (BUTTON, TEXT, ICON, ...) get a CLICK "NAVIGATE_SCREEN" action replacing an earlier one.',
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
        if (type === 'POPUP_BUTTON')
          throw new BadRequestException(
            `${label}: POPUP_BUTTON mở popup, không mở màn hình; dùng NAVIGATION_BUTTON hoặc BUTTON.`,
          );
        const target =
          item.screen === null
            ? null
            : findScreen(screens, reqString(item, 'screen', 200), label);
        if (target && type !== 'NAVIGATION_BUTTON') {
          const schema = catalog.get(type)?.propertySchema as
            { actions?: unknown } | undefined;
          if (
            Array.isArray(schema?.actions) &&
            !schema.actions.some(
              (action) => upper(action) === 'NAVIGATE_SCREEN',
            )
          )
            throw new BadRequestException(
              `${label}: ${type} không có hành động mở màn hình.`,
            );
        }
        return { widget, type, target };
      });
      for (const { widget, type, target } of planned) {
        if (type === 'NAVIGATION_BUTTON') {
          widget.config = {
            ...(widget.config ?? {}),
            targetScreenId: target?.id ?? '',
          };
          continue;
        }
        const actions = (widget.actions ?? []).filter(
          (action) => !isClickNavigation(action),
        );
        if (target)
          actions.push({
            event: 'CLICK',
            action: 'NAVIGATE_SCREEN',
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
  {
    name: 'create_screen',
    kind: 'propose',
    description:
      'Add an empty screen (page) to the project, created when the proposal is applied; only when the user asks. The name keeps letters, digits and "_" and cannot start with a digit (fixed automatically). Returns its id for set_navigation.',
    args: '{name}',
    async run(args, context) {
      const requested = reqString(args, 'name', 150);
      const name = screenName(requested);
      if (!name)
        throw new BadRequestException(
          `Tên màn hình "${requested}" không có chữ hoặc số.`,
        );
      if (context.draft.screenOperations.length >= 20)
        throw new BadRequestException('Tối đa 20 màn hình mới mỗi đề xuất.');
      const existing = (await projectScreens(context)).find(
        (screen) => screen.name.trim().toLowerCase() === name.toLowerCase(),
      );
      if (existing)
        throw new BadRequestException(
          `Đã có màn hình "${existing.name}" (${existing.id}); dùng nó, không tạo lại.`,
        );
      const screenId = randomUUID();
      context.draft.screenOperations.push({
        type: 'CREATE_SCREEN',
        screenId,
        name,
      });
      return {
        id: screenId,
        name,
        ...(name !== requested.trim()
          ? { renamed: `${requested} → ${name}` }
          : {}),
      };
    },
  },
  {
    name: 'list_database_connections',
    kind: 'read',
    description:
      'Database connections of the project (sources of DATA_TABLE rows).',
    args: '{}',
    async run(_args, context) {
      return (await databaseConnections(context)).map((item) => ({
        id: item.id,
        name: item.name,
        type: item.type,
        database: item.databaseName,
      }));
    },
  },
  {
    name: 'read_database_schema',
    kind: 'read',
    description:
      'Tables and views of a database connection with their columns; query filters table names. Use the exact names it returns.',
    args: '{connection?,query?}',
    async run(args, context) {
      const connection = findConnection(
        await databaseConnections(context),
        optString(args, 'connection', 200),
      );
      const schema = await databaseSchema(context, connection);
      const words = (optString(args, 'query', 200) ?? '')
        .toLowerCase()
        .split(/[\s,]+/)
        .filter(Boolean);
      const tables = words.length
        ? schema.tables.filter((table) =>
            words.some((word) => table.name.toLowerCase().includes(word)),
          )
        : schema.tables;
      return {
        connection: connection.name,
        total: tables.length,
        tables: tables.slice(0, 60).map((table) => ({
          table: tableLabel(table),
          kind: table.kind,
          columns: table.columns
            .slice(0, 40)
            .map((column) => `${column.name} ${column.dataType}`)
            .join(', '),
        })),
        ...(schema.truncated ? { note: 'Schema có thể chưa đủ cột.' } : {}),
      };
    },
  },
  {
    name: 'set_data_table',
    kind: 'propose',
    description: `Fill a DATA_TABLE widget with rows of a database connection: table = exact table name from read_database_schema (runs SELECT * FROM it), or query = the user's own read-only SELECT. One DATA_TABLE per table. Runs the query once to load columns and preview rows. maxRows ≤ ${DATA_TABLE_MAX_ROWS} (default ${DATA_TABLE_DEFAULT_MAX_ROWS}; "all rows" = ${DATA_TABLE_MAX_ROWS}).`,
    args: '{widgetId,connection?,table?,query?,title?,maxRows?}',
    async run(args, context) {
      const widget = context.draft.widget(reqString(args, 'widgetId', 200));
      if (widget.type.toUpperCase() !== 'DATA_TABLE')
        throw new BadRequestException(
          `${widget.name} (${widget.type}) không phải DATA_TABLE; thêm DATA_TABLE bằng add_widgets trước.`,
        );
      const connection = findConnection(
        await databaseConnections(context),
        optString(args, 'connection', 200),
      );
      const tableRef = optString(args, 'table', 300);
      const query = optString(args, 'query', 20000);
      if (Boolean(tableRef) === Boolean(query))
        throw new BadRequestException(
          'Cần đúng một trong "table" hoặc "query".',
        );
      let sql: string;
      let title = optString(args, 'title', 200);
      if (tableRef) {
        const schema = await databaseSchema(context, connection);
        const { table, candidates } = findDatabaseTable(
          schema.tables,
          tableRef,
        );
        if (!table) {
          const close = candidates.length
            ? candidates.map(tableLabel)
            : closeTables(schema.tables, tableRef);
          throw new BadRequestException(
            `${candidates.length ? `Có ${candidates.length} bảng tên` : 'Không có bảng'} "${tableRef}" trong ${connection.name}.${close.length ? ` Bảng gần giống: ${close.join(', ')}.` : ''} Hỏi người dùng; không tự chọn bảng khác.`,
          );
        }
        sql = selectAllSql(table, connection.type);
        title ??= tableLabel(table);
      } else {
        sql = query!.trim();
        const checked = checkReadOnlySql(sql, connection.type as DatabaseType);
        if (!checked.ok)
          throw new BadRequestException(
            `Câu SQL bị từ chối: ${SQL_GUARD_MESSAGES[checked.reason]}${checked.detail ? ` (${checked.detail})` : ''}. Bảng chỉ chạy được một câu SELECT chỉ đọc.`,
          );
      }
      const maxRows = Math.round(
        optNumber(args, 'maxRows', { min: 1, max: DATA_TABLE_MAX_ROWS }) ??
          DATA_TABLE_DEFAULT_MAX_ROWS,
      );
      let result: Awaited<ReturnType<AgentDatabase['query']>> | undefined;
      let previewError: string | undefined;
      if (context.database) {
        result = await context.database.query(connection.id, sql, maxRows);
        if (!result.success) {
          previewError = [result.message, result.detail]
            .filter(Boolean)
            .join(': ');
          // Query refused by the database (wrong column, syntax): fix it, keep nothing.
          if (query)
            throw new BadRequestException(
              `Database không chạy được câu SQL: ${previewError}`,
            );
          result = undefined;
        }
      } else previewError = 'Không chạy thử được truy vấn trên máy chủ này.';
      widget.config = {
        ...(widget.config ?? {}),
        ...dataTableConfig({
          connectionId: connection.id,
          sql,
          maxRows,
          title,
          result,
        }),
      };
      return {
        widget: widget.name,
        connection: connection.name,
        query: sql,
        ...(result
          ? {
              columns: result.columns.slice(0, 30).map((column) => column.name),
              previewRows: Math.min(result.rows.length, 20),
            }
          : { previewError }),
      };
    },
  },
  {
    name: 'translate_screen',
    kind: 'propose',
    description: `Translate widget texts (default: selection, else the whole screen) through the project glossary: each text becomes {t.key} (a term with the same text is reused, else a new key), and terms get AI texts for the project languages they lack; texts already in the glossary are kept. locales = some project languages (default: all). Up to ${MAX_NEW_TERMS} new keys per call; call again for the rest. Texts with {…} placeholders and units are left alone.`,
    args: '{ids?,locales?}',
    async run(args, context) {
      const ids = stringList(args, 'ids', WIDGET_LIMIT);
      const chosen = ids.length ? ids : context.selection;
      const languages = await context.prisma.projectLanguage.findMany({
        where: { projectId: context.draft.screen.projectId },
        select: { locale: true, isDefault: true },
      });
      const defaultLocale = languages.find((item) => item.isDefault)?.locale;
      if (!defaultLocale)
        throw new BadRequestException(
          'Dự án chưa có ngôn ngữ gốc; người dùng thiết lập ngôn ngữ ở mục Đa ngôn ngữ trước.',
        );
      const others = languages
        .filter((item) => !item.isDefault)
        .map((item) => item.locale);
      const requested = stringList(args, 'locales', 50);
      const unknown = requested.filter(
        (locale) =>
          !languages.some(
            (item) => item.locale.toLowerCase() === locale.toLowerCase(),
          ),
      );
      if (unknown.length)
        throw new BadRequestException(
          `Dự án chưa có ngôn ngữ ${unknown.join(', ')} (đang có: ${languages.map((item) => item.locale).join(', ')}). Người dùng thêm ngôn ngữ ở mục Đa ngôn ngữ trước; không tự thêm.`,
        );
      const targetLocales = requested.length
        ? others.filter((locale) =>
            requested.some(
              (item) => item.toLowerCase() === locale.toLowerCase(),
            ),
          )
        : others;
      if (!targetLocales.length)
        throw new BadRequestException(
          `Dự án chỉ có ngôn ngữ gốc ${defaultLocale}; người dùng thêm ngôn ngữ cần dịch ở mục Đa ngôn ngữ trước.`,
        );

      const stored = await context.prisma.projectGlossaryTerm.findMany({
        where: { projectId: context.draft.screen.projectId },
        select: { key: true, texts: true },
      });
      // Terms of this request (earlier calls) on top of the stored glossary.
      const terms = new Map(
        stored.map((term) => [term.key, term.texts as Record<string, string>]),
      );
      for (const operation of context.draft.glossaryOperations)
        terms.set(operation.key, {
          ...operation.texts,
          ...(terms.get(operation.key) ?? {}),
        });
      const room = GLOSSARY_MAX_TERMS - terms.size;
      const widgets = chosen.length
        ? chosen.map((id) => context.draft.widget(id))
        : context.draft.widgets;
      const plan = planTranslation({
        widgets,
        terms: [...terms].map(([key, texts]) => ({ key, texts })),
        defaultLocale,
        targetLocales,
        maxNewTerms: Math.max(0, Math.min(MAX_NEW_TERMS, room)),
      });

      for (const { widgetId, property, key } of plan.replacements) {
        const widget = context.draft.widgets.find(
          (item) => item.id === widgetId,
        )!;
        const config = structuredClone(widget.config ?? {});
        setValueAtPath(config, property, `{t.${key}}`);
        widget.config = config;
      }

      // One AI pass per language, only for the keys that lack it.
      const translated = new Map<string, Record<string, string>>();
      let untranslated = 0;
      let translateError: string | undefined;
      for (const locale of targetLocales) {
        const items = [...plan.fill]
          .filter(([, item]) => item.locales.includes(locale))
          .map(([key, item]) => ({ key, source: item.source }));
        if (!items.length) continue;
        let texts = new Map<string, string>();
        if (context.translate)
          try {
            texts = await context.translate(items, locale);
          } catch (error) {
            translateError =
              error instanceof Error ? error.message : 'AI dịch lỗi';
          }
        else translateError = 'Máy chủ không có AI dịch.';
        for (const item of items) {
          const text = texts.get(item.key)?.trim();
          if (!text) {
            untranslated += 1;
            continue;
          }
          translated.set(item.key, {
            ...(translated.get(item.key) ?? {}),
            [locale]: text,
          });
        }
      }

      const operations = context.draft.glossaryOperations;
      const record = (
        key: string,
        texts: Record<string, string>,
        isNew: boolean,
      ) => {
        const existing = operations.find((item) => item.key === key);
        if (existing) Object.assign(existing.texts, texts);
        else operations.push({ key, texts: { ...texts }, isNew });
      };
      for (const [key, source] of plan.newTerms)
        record(key, { [defaultLocale]: source, ...translated.get(key) }, true);
      for (const [key, texts] of translated)
        if (!plan.newTerms.has(key))
          record(key, texts, !stored.some((term) => term.key === key));

      return {
        locales: targetLocales,
        converted: plan.replacements.length,
        newKeys: plan.newTerms.size,
        reusedKeys: plan.reused,
        translatedTexts: [...translated.values()].reduce(
          (sum, texts) => sum + Object.keys(texts).length,
          0,
        ),
        ...(untranslated ? { untranslated } : {}),
        ...(translateError ? { translateError } : {}),
        ...(plan.remaining
          ? {
              remaining: plan.remaining,
              note:
                room <= MAX_NEW_TERMS
                  ? `Từ điển đã gần đầy (tối đa ${GLOSSARY_MAX_TERMS} khóa).`
                  : 'Còn chữ chưa đổi: gọi lại translate_screen.',
            }
          : {}),
        ...(plan.unknownKeys.length
          ? { unknownKeys: plan.unknownKeys.slice(0, 20) }
          : {}),
        ...(plan.skipped.length
          ? {
              skipped: plan.skipped.length,
              skippedSample: plan.skipped.slice(0, 10),
            }
          : {}),
      };
    },
  },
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
  {
    name: 'create_tags',
    kind: 'propose',
    description: 'Propose new tags (temporary ids can be bound at once).',
    args: '{tags:[{datasourceId,name,address,dataType,access?,unit?}]}',
    async run(args, context) {
      const items = objectList(args, 'tags', 200);
      const sources = new Set(
        (
          await context.prisma.datasource.findMany({
            where: { projectId: context.draft.screen.projectId },
            select: { id: true },
          })
        ).map((item) => item.id),
      );
      const existing = new Set(
        (await projectTags(context)).map(
          (tag) => `${tag.datasourceId}|${normalizeText(tag.name)}`,
        ),
      );
      const created: { id: string; name: string }[] = [];
      for (const [index, item] of items.entries()) {
        const datasourceId = reqString(item, 'datasourceId', 100);
        if (!sources.has(datasourceId))
          throw new BadRequestException(
            `tags[${index}]: kết nối ${datasourceId} không thuộc dự án.`,
          );
        const name = reqString(item, 'name', 150).trim();
        const key = `${datasourceId}|${normalizeText(name)}`;
        if (existing.has(key))
          throw new BadRequestException(
            `tags[${index}]: đã có tag "${name}" trong kết nối này.`,
          );
        existing.add(key);
        const tagId = randomUUID();
        context.draft.addTagOperation({
          type: 'CREATE_TAG',
          tagId,
          tag: {
            datasourceId,
            name,
            address: reqString(item, 'address', 512).trim(),
            dataType: reqString(item, 'dataType', 50).trim(),
            access: oneOf(
              item,
              'access',
              ['READ', 'WRITE', 'READ_WRITE'] as const,
              'READ',
            ),
            ...(optString(item, 'unit', 50)
              ? { unit: optString(item, 'unit', 50) }
              : {}),
          },
        });
        created.push({ id: tagId, name });
      }
      return { created };
    },
  },
  {
    name: 'import_from_datasource',
    kind: 'propose',
    description: 'Propose tags from OPC UA nodes seen with browse_datasource.',
    args: '{datasourceId,nodeIds[],prefix?}',
    async run(args, context) {
      const datasourceId = reqString(args, 'datasourceId', 100);
      const nodeIds = stringList(args, 'nodeIds', 200, true);
      const prefix = optString(args, 'prefix', 50) ?? '';
      const cache =
        (context.cache.get('nodes') as Map<string, BrowsedNode> | undefined) ??
        new Map();
      const existing = new Set(
        (await projectTags(context))
          .filter((tag) => tag.datasourceId === datasourceId)
          .map((tag) => tag.address),
      );
      const created: { id: string; name: string }[] = [];
      const skipped: string[] = [];
      for (const nodeId of nodeIds) {
        const node = cache.get(`${datasourceId}|${nodeId}`);
        if (!node)
          throw new BadRequestException(
            `Node ${nodeId} chưa được duyệt. Gọi browse_datasource trước.`,
          );
        if (
          node.nodeClass !== 'Variable' ||
          !node.dataType ||
          existing.has(node.nodeId)
        ) {
          skipped.push(node.displayName || nodeId);
          continue;
        }
        const tagId = randomUUID();
        const name = `${prefix}${node.displayName || node.browseName}`.slice(
          0,
          150,
        );
        context.draft.addTagOperation({
          type: 'CREATE_TAG',
          tagId,
          tag: {
            datasourceId,
            name,
            address: node.nodeId,
            dataType: node.dataType,
            access: 'READ',
            metadata: {
              browseName: node.browseName,
              displayName: node.displayName,
              path: node.path,
            },
          },
        });
        created.push({ id: tagId, name });
      }
      return { created, skipped };
    },
  },
  {
    name: 'update_tags',
    kind: 'propose',
    description: 'Propose tag name/unit/dataType/group changes.',
    args: '{updates:[{id,name?,unit?,dataType?,group?}]}',
    async run(args, context) {
      const updates = objectList(args, 'updates', 500);
      const tags = new Map(
        (await projectTags(context)).map((tag) => [tag.id, tag]),
      );
      for (const [index, update] of updates.entries()) {
        const id = reqString(update, 'id', 100);
        const tag = tags.get(id);
        if (!tag)
          throw new BadRequestException(
            `updates[${index}]: tag ${id} không tồn tại.`,
          );
        const patch: Record<string, unknown> = {};
        const name = optString(update, 'name', 150);
        if (name) patch.name = name.trim();
        const unit = optString(update, 'unit', 50);
        if (unit !== undefined) patch.unit = unit;
        const dataType = optString(update, 'dataType', 50);
        if (dataType) patch.dataType = dataType;
        const group = optString(update, 'group', 80);
        if (group !== undefined) {
          const config =
            tag.config && typeof tag.config === 'object'
              ? (tag.config as Record<string, unknown>)
              : {};
          patch.metadata = { ...config, group };
        }
        if (!Object.keys(patch).length) continue;
        context.draft.addTagOperation({
          type: 'UPDATE_TAG',
          tagId: id,
          name: tag.name,
          patch,
        });
      }
      return { updated: updates.length };
    },
  },
  {
    name: 'rename_tags',
    kind: 'propose',
    description:
      'Bulk rename: find→replace in tag names (regex:true for regex), filtered by ids or datasourceId.',
    args: '{find,replace,regex?,ids?,datasourceId?}',
    async run(args, context) {
      const find = reqString(args, 'find', 200);
      const replace = optString(args, 'replace', 200) ?? '';
      const ids = new Set(stringList(args, 'ids', 5000));
      const datasourceId = optString(args, 'datasourceId', 100);
      let pattern: RegExp;
      try {
        pattern = optBoolean(args, 'regex')
          ? new RegExp(find, 'g')
          : new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      } catch {
        throw new BadRequestException('Biểu thức regex không hợp lệ.');
      }
      const tags = (await projectTags(context)).filter(
        (tag) =>
          (!ids.size || ids.has(tag.id)) &&
          (!datasourceId || tag.datasourceId === datasourceId),
      );
      const taken = new Set(
        tags.map((tag) => `${tag.datasourceId}|${normalizeText(tag.name)}`),
      );
      const renamed: { from: string; to: string }[] = [];
      const conflicts: string[] = [];
      for (const tag of tags) {
        const next = tag.name.replace(pattern, replace).trim();
        if (!next || next === tag.name) continue;
        const key = `${tag.datasourceId}|${normalizeText(next)}`;
        if (taken.has(key) && normalizeText(next) !== normalizeText(tag.name)) {
          conflicts.push(`${tag.name} → ${next}`);
          continue;
        }
        if (renamed.length >= 2000) break;
        taken.add(key);
        context.draft.addTagOperation({
          type: 'UPDATE_TAG',
          tagId: tag.id,
          name: tag.name,
          patch: { name: next.slice(0, 150) },
        });
        renamed.push({ from: tag.name, to: next });
      }
      return {
        count: renamed.length,
        sample: renamed.slice(0, 30),
        conflicts: conflicts.slice(0, 30),
      };
    },
  },
  {
    name: 'delete_tags',
    kind: 'propose',
    description:
      'Propose deleting tags that no screen uses (used ones are refused).',
    args: '{ids[]}',
    async run(args, context) {
      const ids = stringList(args, 'ids', 500, true);
      const tags = new Map(
        (await projectTags(context)).map((tag) => [tag.id, tag]),
      );
      const used = await usedTagIds(context, ids);
      const deleted: string[] = [];
      const refused: string[] = [];
      for (const id of ids) {
        const tag = tags.get(id);
        if (!tag) continue;
        if (used.has(id)) {
          refused.push(tag.name);
          continue;
        }
        context.draft.addTagOperation({
          type: 'DELETE_TAG',
          tagId: id,
          name: tag.name,
        });
        deleted.push(tag.name);
      }
      return { deleted, refusedInUse: refused };
    },
  },
];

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

/** Tool list for the system prompt. */
export function describeTools(options: { explicitTags?: boolean } = {}) {
  return tools
    .filter((tool) => !options.explicitTags || !TAG_ADMIN_TOOLS.has(tool.name))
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
  };
}
