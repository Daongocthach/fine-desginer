import { ICON_DATA_PROPERTIES } from '../../../hmi-core/icon-bindings';
import {
  RETIRED_EQUIPMENT_TYPES,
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
import { LAYOUT_MODES, arrange, findFreeArea, type LayoutMode } from './layout';
import { lintScreen } from './screen-lint';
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
  /** Cache shared by the tools of one request. */
  cache: Map<string, unknown>;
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
          type: { notIn: [...RETIRED_EQUIPMENT_TYPES] },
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
  return {
    id: widget.id,
    name: widget.name,
    type: widget.type,
    x: position.x,
    y: position.y,
    w: position.width,
    h: position.height,
    ...(widget.parentWidgetId ? { parent: widget.parentWidgetId } : {}),
    ...(widget.locked ? { locked: true } : {}),
    ...(widget.visible === false ? { hidden: true } : {}),
    ...(widget.bindings?.length
      ? { bound: widget.bindings.map((binding) => binding.property) }
      : {}),
  };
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
    case 'ICON':
      if (typeof config.iconLevelProperty === 'string')
        return [{ property: config.iconLevelProperty, role: 'level' }];
      if (config.iconStatusEnabled === true)
        return [
          {
            property: config.iconStatusProperty === 'open' ? 'open' : 'running',
            role: config.iconStatusProperty === 'open' ? 'open' : 'run',
          },
          { property: 'alarm', role: 'fault' },
        ];
      return [];
    case 'NUMERIC_VALUE':
    case 'GAUGE':
    case 'LINEAR_GAUGE':
    case 'PROGRESS_BAR':
      return [{ property: 'value', role: named('value') }];
    case 'LED':
    case 'INDICATOR':
      return [{ property: 'value', role: named('run') }];
    default:
      return [];
  }
}

/** Equipment words of a widget: its name without role words ("Bơm P101 - tốc độ" → "Bơm P101"). */
function equipmentOf(widget: ScreenDesignWidgetDto) {
  return widget.name.split(/\s[-–:|]\s/)[0];
}

/* ------------------------------------------------------------------ tools */

const tools: AgentTool[] = [
  {
    name: 'get_screen_summary',
    kind: 'read',
    description:
      'Kích thước, nền và danh sách rút gọn widget của bản nháp (id, tên, loại, vị trí, thuộc tính đã gắn).',
    args: '{"limit"?:number≤300}',
    async run(args, context) {
      const limit = optNumber(args, 'limit', { min: 1, max: 300 }) ?? 150;
      const { draft } = context;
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
      };
    },
  },
  {
    name: 'read_widgets',
    kind: 'read',
    description:
      'Đọc đầy đủ widget (config, bindings kèm tên tag, actions) theo id, loại hoặc từ khóa tên.',
    args: '{"ids"?:string[],"type"?:string,"query"?:string,"limit"?:number≤30}',
    async run(args, context) {
      const ids = new Set(stringList(args, 'ids', 100));
      const type = optString(args, 'type', 100)?.toUpperCase();
      const query = optString(args, 'query', 200);
      const limit = optNumber(args, 'limit', { min: 1, max: 30 }) ?? 20;
      const words = query ? normalizeText(query).split(' ') : [];
      const tags = new Map(
        (await projectTags(context)).map((tag) => [tag.id, tag.name]),
      );
      return context.draft.widgets
        .filter(
          (widget) =>
            (!ids.size || ids.has(widget.id!)) &&
            (!type || widget.type.toUpperCase() === type) &&
            (!words.length ||
              words.every((word) => normalizeText(widget.name).includes(word))),
        )
        .slice(0, limit)
        .map((widget) => ({
          ...widget,
          bindings: (widget.bindings ?? []).map((binding) => ({
            ...binding,
            tagName: tags.get(binding.tagId) ?? '(không tồn tại)',
          })),
        }));
    },
  },
  {
    name: 'search_widget_types',
    kind: 'read',
    description:
      'Tìm loại widget trong catalog (type, tên, nhóm, kích thước mặc định, thuộc tính gắn tag được).',
    args: '{"query"?:string,"category"?:string}',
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
                  `${item.type.replace(/_/g, ' ')} ${item.name} ${item.description ?? ''}`,
                ).includes(word),
              )),
        )
        .map((item) => ({
          type: item.type,
          name: item.name,
          category: item.category,
          size: [item.defaultWidth, item.defaultHeight],
          bindable: bindableOf(item),
        }));
    },
  },
  {
    name: 'inspect_widget_type',
    kind: 'read',
    description: 'Cấu hình mặc định và schema thuộc tính của một loại widget.',
    args: '{"type":string}',
    async run(args, context) {
      const type = reqString(args, 'type', 100).toUpperCase();
      const found = (await definitions(context)).find(
        (item) => item.type === type,
      );
      if (!found)
        throw new BadRequestException(`Không có loại widget ${type}.`);
      return found;
    },
  },
  {
    name: 'list_screens',
    kind: 'read',
    description: 'Các màn hình của dự án (để tạo nút điều hướng).',
    args: '{}',
    async run(_args, context) {
      return context.prisma.screen.findMany({
        where: { projectId: context.draft.screen.projectId },
        select: { id: true, name: true, type: true },
        orderBy: { name: 'asc' },
        take: 200,
      });
    },
  },
  {
    name: 'list_datasources',
    kind: 'read',
    description: 'Các kết nối dữ liệu (OPC UA, Modbus…) của dự án và số tag.',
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
      'Tìm tag/biến của dự án theo từ khóa (bỏ dấu), kết nối, kiểu; "unused":true chỉ lấy tag chưa dùng.',
    args: '{"query"?:string,"datasourceId"?:string,"dataType"?:string,"unused"?:boolean,"page"?:number,"pageSize"?:number≤50}',
    async run(args, context) {
      const query = optString(args, 'query', 200);
      const datasourceId = optString(args, 'datasourceId', 100);
      const dataType = optString(args, 'dataType', 50)?.toLowerCase();
      const unused = optBoolean(args, 'unused');
      const page = optNumber(args, 'page', { min: 1, max: 10000 }) ?? 1;
      const pageSize = optNumber(args, 'pageSize', { min: 1, max: 50 }) ?? 30;
      const words = query
        ? normalizeText(query).split(' ').filter(Boolean)
        : [];
      const used = unused ? await usedTagIds(context) : undefined;
      const tags = (await projectTags(context)).filter((tag) => {
        if (datasourceId && tag.datasourceId !== datasourceId) return false;
        if (dataType && !tag.dataType.toLowerCase().includes(dataType))
          return false;
        if (used?.has(tag.id)) return false;
        if (!words.length) return true;
        const text = normalizeText(tagText(tag));
        const compact = compactText(tagText(tag));
        return words.every(
          (word) =>
            text.includes(word) || compact.includes(word.replace(/\s/g, '')),
        );
      });
      return {
        total: tags.length,
        page,
        tags: tags
          .slice((page - 1) * pageSize, page * pageSize)
          .map((tag) => compactTag(tag, context.draft.pendingTags.has(tag.id))),
      };
    },
  },
  {
    name: 'inspect_tags',
    kind: 'read',
    description:
      'Chi tiết tag (địa chỉ, kiểu, đơn vị, cấu hình) và nơi đang dùng.',
    args: '{"ids":string[]≤50}',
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
    description: `Đoán tag cho từng vai trò của một thiết bị kể cả khi tên không theo quy ước. Vai trò: ${TAG_ROLE_NAMES.join(', ')}.`,
    args: '{"roles":string[],"equipment"?:string,"candidates"?:number≤5}',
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
      const candidates = optNumber(args, 'candidates', { min: 1, max: 5 }) ?? 3;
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
      'Rà soát biến: tag chưa dùng, trùng tên, trùng địa chỉ, số thiếu đơn vị, binding trỏ tới tag không còn.',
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
    description:
      'Duyệt node của kết nối OPC UA (con trực tiếp của nodeId; mặc định thư mục Objects).',
    args: '{"datasourceId":string,"nodeId"?:string}',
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
      'Chấm điểm bản nháp 0–100 và liệt kê lỗi bố cục, màu cảnh báo, thiếu đơn vị, chưa gắn tag.',
    args: '{}',
    async run(_args, context) {
      const report = lintScreen(context.draft.document, context.draft.screen);
      return { ...report, issues: report.issues.slice(0, 40) };
    },
  },
  {
    name: 'list_templates',
    kind: 'read',
    description:
      'Mẫu thẻ thiết bị dựng sẵn (bơm, động cơ, van, bồn, cảm biến) và vai trò tag của từng mẫu.',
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
      'Thêm widget từ catalog vào bản nháp (vị trí tuyệt đối, px). Trả id mới để dùng tiếp.',
    args: '{"widgets":[{"type":string,"name":string,"x":number,"y":number,"width"?:number,"height"?:number,"config"?:object,"parentWidgetId"?:string}]}≤100',
    async run(args, context) {
      const items = objectList(args, 'widgets', 100);
      const catalog = new Map(
        (await definitions(context)).map((item) => [item.type, item]),
      );
      if (context.draft.widgets.length + items.length > WIDGET_LIMIT)
        throw new BadRequestException(`Tối đa ${WIDGET_LIMIT} widget.`);
      const widgets = items.map((item, index) => {
        const type = reqString(item, 'type', 100).toUpperCase();
        const definition = catalog.get(type);
        if (!definition)
          throw new BadRequestException(
            `widgets[${index}]: không có loại ${type}. Dùng search_widget_types.`,
          );
        const parent = optString(item, 'parentWidgetId', 100);
        if (parent) context.draft.widget(parent);
        return {
          id: randomUUID(),
          name: reqString(item, 'name', 200),
          type,
          parentWidgetId: parent ?? null,
          position: {
            x: Math.round(optNumber(item, 'x') ?? 0),
            y: Math.round(optNumber(item, 'y') ?? 0),
            width: Math.round(
              optNumber(item, 'width', { min: 1 }) ?? definition.defaultWidth,
            ),
            height: Math.round(
              optNumber(item, 'height', { min: 1 }) ?? definition.defaultHeight,
            ),
            rotation: 0,
          },
          visible: true,
          locked: false,
          config: optRecord(item, 'config') ?? {},
          bindings: [],
          actions: [],
        } as ScreenDesignWidgetDto;
      });
      return { ids: context.draft.addWidgets(widgets) };
    },
  },
  {
    name: 'update_widgets',
    kind: 'propose',
    description:
      'Sửa widget: tên, vị trí, kích thước, ẩn/hiện, zIndex, config (gộp vào config hiện tại).',
    args: '{"updates":[{"id":string,"name"?:string,"x"?,"y"?,"width"?,"height"?,"zIndex"?,"visible"?:boolean,"config"?:object}]}≤200',
    async run(args, context) {
      const updates = objectList(args, 'updates', 200);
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
        if (config) widget.config = { ...(widget.config ?? {}), ...config };
      }
      return { updated: updates.length };
    },
  },
  {
    name: 'remove_widgets',
    kind: 'propose',
    description: 'Xóa widget khỏi bản nháp (con của chúng bị xóa theo).',
    args: '{"ids":string[]}',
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
    description: 'Đổi màu nền màn hình.',
    args: '{"background":string}',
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
    description: `Sắp xếp widget (mặc định là widget đang chọn): ${LAYOUT_MODES.join(', ')}.`,
    args: '{"ids"?:string[],"mode":string,"gap"?:number,"columns"?:number,"x"?:number,"y"?:number}',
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
      'Gắn tag vào thuộc tính widget. Mặc định READ; WRITE/TWO_WAY chỉ khi người dùng yêu cầu rõ.',
    args: '{"bindings":[{"widgetId":string,"property":string,"tagId":string,"mode"?:"READ"|"WRITE"|"TWO_WAY"}]}≤200',
    async run(args, context) {
      const items = objectList(args, 'bindings', 200);
      const tags = new Map(
        (await projectTags(context)).map((tag) => [tag.id, tag]),
      );
      const catalog = new Map(
        (await definitions(context)).map((item) => [item.type, item]),
      );
      for (const [index, item] of items.entries()) {
        const widget = context.draft.widget(reqString(item, 'widgetId', 100));
        const property = reqString(item, 'property', 100);
        const tagId = reqString(item, 'tagId', 100);
        if (!tags.has(tagId))
          throw new BadRequestException(
            `bindings[${index}]: tag ${tagId} không tồn tại. Dùng search_tags.`,
          );
        const bindable = bindableOf(catalog.get(widget.type.toUpperCase()));
        if (bindable.length && !bindable.includes(property))
          throw new BadRequestException(
            `bindings[${index}]: ${widget.type} chỉ gắn được ${bindable.join(', ')}.`,
          );
        const mode = oneOf(
          item,
          'mode',
          ['READ', 'WRITE', 'TWO_WAY'] as const,
          'READ',
        );
        context.draft.bind(widget.id!, property, tagId, mode);
      }
      return { bound: items.length };
    },
  },
  {
    name: 'unbind_tags',
    kind: 'propose',
    description: 'Bỏ gắn tag (một thuộc tính hoặc toàn bộ widget).',
    args: '{"bindings":[{"widgetId":string,"property"?:string}]}',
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
    name: 'auto_bind',
    kind: 'propose',
    description:
      'Tự gắn tag cho widget thiết bị/giá trị chưa gắn (mặc định: đang chọn, hoặc cả màn hình) theo tên widget hoặc "equipment".',
    args: '{"ids"?:string[],"equipment"?:string,"minConfidence"?:number}',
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
    description: `Thêm thẻ thiết bị dựng sẵn (${EQUIPMENT_KINDS.join(', ')}) vào chỗ trống và tự gắn tag theo vai trò.`,
    args: '{"kind":string,"label":string,"equipment"?:string,"x"?:number,"y"?:number,"autoBind"?:boolean}',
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
      if (optBoolean(args, 'autoBind') !== false) {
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
        panelId: ids[0],
        position: { x, y },
        size: template.size,
        bound,
        missing,
      };
    },
  },
  {
    name: 'clone_and_remap',
    kind: 'propose',
    description:
      'Nhân bản cụm widget sang thiết bị khác: đổi "from" → "to" trong tên widget và tên tag đã gắn (vd P101 → P102).',
    args: '{"ids"?:string[],"from":string,"to":string,"dx"?:number,"dy"?:number}',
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
        else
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
        copy.bindings = (copy.bindings ?? []).flatMap((binding) => {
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
      return { ids: newIds, unmatchedBindings: unmatched };
    },
  },
  {
    name: 'create_tags',
    kind: 'propose',
    description:
      'Đề xuất tạo tag mới (id tạm dùng để gắn ngay). Cần datasourceId từ list_datasources.',
    args: '{"tags":[{"datasourceId":string,"name":string,"address":string,"dataType":string,"access"?:"READ"|"WRITE"|"READ_WRITE","unit"?:string}]}≤200',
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
    description:
      'Đề xuất tạo tag từ các node OPC UA đã duyệt bằng browse_datasource (tên = tiền tố + tên node).',
    args: '{"datasourceId":string,"nodeIds":string[]≤200,"prefix"?:string}',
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
    description:
      'Đề xuất sửa tên, đơn vị, kiểu dữ liệu hoặc nhóm (group) của tag.',
    args: '{"updates":[{"id":string,"name"?:string,"unit"?:string,"dataType"?:string,"group"?:string}]}≤500',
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
      'Đổi tên hàng loạt: thay "find" bằng "replace" trong tên tag (regex nếu "regex":true). Lọc theo ids hoặc datasourceId.',
    args: '{"find":string,"replace":string,"regex"?:boolean,"ids"?:string[],"datasourceId"?:string}',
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
      'Đề xuất xóa tag KHÔNG được dùng ở bất kỳ màn hình nào (tag đang dùng bị từ chối). Người dùng phải duyệt riêng.',
    args: '{"ids":string[]≤500}',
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

/** Tool list for the system prompt. */
export function describeTools() {
  return tools
    .map(
      (tool) =>
        `- ${tool.name} ${tool.args} — ${tool.kind === 'read' ? '[đọc] ' : ''}${tool.description}`,
    )
    .join('\n');
}

export async function runTool(
  name: string,
  rawArgs: unknown,
  context: AgentToolContext,
) {
  const tool = AGENT_TOOLS.get(name);
  if (!tool) throw new BadRequestException(`Không có công cụ "${name}".`);
  return tool.run(asArgs(rawArgs), context);
}

export function createToolContext(
  prisma: PrismaService,
  draft: AgentDraft,
  options: { selection?: string[]; browse?: AgentToolContext['browse'] } = {},
): AgentToolContext {
  const cache = new Map<string, unknown>();
  const known = new Set(draft.widgets.map((widget) => widget.id));
  return {
    prisma,
    draft,
    selection: (options.selection ?? []).filter((id) => known.has(id)),
    browse: options.browse,
    cache,
  };
}
