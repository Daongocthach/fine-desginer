import { BadRequestException } from '@nestjs/common';
import { ICON_DATA_PROPERTIES } from '../../../hmi-core/icon-bindings';
import { RETIRED_WIDGET_TYPES } from '../../../hmi-core/retired-equipment';
import { REMOVED_WIDGET_TYPES } from '../../../hmi-core/runtime-retired';
import type { ScreenDesignWidgetDto } from '../../screens/dto/save-screen-design.dto';
import { type DraftTag } from './agent-draft';
import type { AgentToolContext } from './agent-tool.types';
import { type AgentDatabase } from './data-table';
import { WIDGET_PURPOSES } from './widget-config';

export const WIDGET_LIMIT = 1000;

/**
 * Widget types of the designer palette (`designer-web` DEFAULT_PALETTE). The
 * agent adds only these; other catalog rows (KPI card, slider, alarm list, ...)
 * stay known so widgets of old screens can still be bound and edited.
 */
export const PALETTE_WIDGET_TYPES: ReadonlySet<string> = new Set([
  'PANEL',
  'TEXT',
  'IMAGE',
  'MODEL_3D',
  'RECTANGLE',
  'ELLIPSE',
  'TRIANGLE',
  'LINE',
  'ICON',
  'BUTTON',
  'SWITCH',
  'INPUT',
  'SELECT',
  'CHECKBOX',
  'RADIO',
  'PROGRESS_BAR',
  'CHART',
  'REALTIME_TREND',
  'AREA_CHART',
  'PIE_CHART',
  'DONUT_CHART',
  'SCATTER_CHART',
  'TAG_TABLE',
  'DATA_TABLE',
  'HTML',
  'GROUP',
  'PUSH_BUTTON',
  'TOGGLE_BUTTON',
  'ROCKER_BUTTON',
  'NAVIGATION_BUTTON',
  'LANGUAGE_SELECTOR',
  'SCREEN_CONTAINER',
  'NAV_MENU',
  'VIDEO',
  'REPEATER',
  'DATETIME',
  'ALARM_INFO',
]);

/* ------------------------------------------------------------------ data */

export interface CatalogEntry {
  type: string;
  name: string;
  category: string;
  description: string | null;
  defaultWidth: number;
  defaultHeight: number;
  defaultConfig: unknown;
  propertySchema: unknown;
}

export async function definitions(
  context: AgentToolContext,
): Promise<CatalogEntry[]> {
  const key = 'definitions';
  if (!context.cache.has(key))
    context.cache.set(
      key,
      await context.prisma.widgetDefinition.findMany({
        where: {
          isActive: true,
          type: { notIn: [...RETIRED_WIDGET_TYPES, ...REMOVED_WIDGET_TYPES] },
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

/** Catalog types the agent may add: the designer palette ones. */
export async function paletteDefinitions(
  context: AgentToolContext,
): Promise<CatalogEntry[]> {
  return (await definitions(context)).filter((item) =>
    PALETTE_WIDGET_TYPES.has(item.type),
  );
}

/** Whether the type declares its bindable properties; save validation then rejects any other one, even with an empty list. */
export function restrictsBindings(
  definition: { propertySchema: unknown } | undefined,
) {
  const schema = definition?.propertySchema as
    { bindable?: unknown } | undefined;
  return Array.isArray(schema?.bindable);
}

export function bindableOf(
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
export function purposeOf(item: CatalogEntry): string | undefined {
  return WIDGET_PURPOSES[item.type] ?? (item.description || undefined);
}

export interface ProjectScreen {
  id: string;
  name: string;
  type: string;
  pending?: boolean;
}

/** Project screens plus the ones this request creates. */
export async function projectScreens(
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
  const renamed = new Map<string, string>();
  for (const state of context.draft.screenStates()) {
    const name = state.document.screen?.name?.trim();
    if (name) renamed.set(state.screen.id, name);
  }
  return [
    ...(context.cache.get(key) as ProjectScreen[]).map((screen) => ({
      ...screen,
      name: renamed.get(screen.id) ?? screen.name,
    })),
    ...context.draft.screenOperations.map((item) => ({
      id: item.screenId,
      name: renamed.get(item.screenId) ?? item.name,
      type: item.screenType ?? 'PAGE',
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

export function findScreen(
  screens: ProjectScreen[],
  ref: string,
  label: string,
) {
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
export async function otherScreenWidgets(
  context: AgentToolContext,
  ref: string,
) {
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

export interface DatabaseConnectionRow {
  id: string;
  name: string;
  type: string;
  databaseName: string;
}

export async function databaseConnections(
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
export function findConnection(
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

export async function databaseSchema(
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
export const CHART_TYPES = new Set([
  'CHART',
  'REALTIME_TREND',
  'AREA_CHART',
  'PIE_CHART',
  'DONUT_CHART',
  'SCATTER_CHART',
]);

/** DEFAULT_SERIES_COLORS of the web charts. */
export const SERIES_COLORS = [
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
export function isSeriesProperty(property: string) {
  return (
    /^series(_[\w-]+)?$/.test(property) ||
    property === 'value' ||
    property === 'value2'
  );
}

export function upper(value: unknown) {
  return String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
}

export function isClickNavigation(action: {
  event?: string;
  action?: string;
  type?: string;
}) {
  return (
    upper(action.event) === 'CLICK' &&
    upper(action.action ?? action.type) === 'NAVIGATE_SCREEN'
  );
}

export function compactTag(tag: DraftTag, pending: boolean) {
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

/** Finds a MODEL_3D widget on the current screen by id or unique name (locked widgets allowed). */
export function findModel3DWidget(
  widgets: readonly ScreenDesignWidgetDto[],
  ref: string,
  label: string,
): ScreenDesignWidgetDto {
  const trimmed = ref.trim();
  const byId = widgets.find((widget) => widget.id === trimmed);
  if (byId) {
    if (byId.type.toUpperCase() !== 'MODEL_3D')
      throw new BadRequestException(
        `${label}: widget "${byId.name}" (${byId.type}) không phải MODEL_3D.`,
      );
    return byId;
  }
  const models = widgets.filter(
    (widget) => widget.type.toUpperCase() === 'MODEL_3D',
  );
  const key = trimmed.toLowerCase();
  const named = models.filter(
    (widget) => widget.name?.trim().toLowerCase() === key,
  );
  if (named.length === 1) return named[0];
  if (named.length > 1)
    throw new BadRequestException(
      `${label}: có ${named.length} widget MODEL_3D tên "${ref}": ${named.map((w) => w.id).join(', ')}. Dùng id.`,
    );
  const available = models.slice(0, 20).map((widget) => widget.name);
  throw new BadRequestException(
    available.length
      ? `${label}: không có widget MODEL_3D "${ref}" trên màn hình này. Có: ${available.join(', ')}.`
      : `${label}: màn hình này chưa có widget MODEL_3D nào.`,
  );
}
