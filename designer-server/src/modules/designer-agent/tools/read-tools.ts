import { BadRequestException } from '@nestjs/common';
import { type DraftTag } from './agent-draft';
import {
  bindableOf,
  compactTag,
  definitions,
  paletteDefinitions,
  projectScreens,
  purposeOf,
  restrictsBindings,
} from './agent-tool-data';
import {
  formatWidgetAction,
  orderedActions,
  summarizeWidget,
  usedTagIds,
} from './agent-tool-widgets';
import type { AgentTool, BrowsedNode } from './agent-tool.types';
import { EQUIPMENT_TEMPLATES } from './equipment-templates';
import { HTML_DESIGN_EXAMPLE, HTML_DESIGN_GUIDE } from './html-design';
import { projectTags } from './project-tags';
import { scadaSearchNotes, searchScadaSymbols } from './scada-library';
import { SCADA_CATALOG_HINT } from './scada-symbols';
import { lintScreen } from './screen-lint';
import {
  TAG_ROLE_NAMES,
  compactText,
  isBoolType,
  isNumberType,
  matchRoles,
  normalizeText,
  tagText,
  type TagRole,
} from './tag-roles';
import {
  optBoolean,
  optLimit,
  optNumber,
  optString,
  reqString,
  stringList,
} from './tool-args';
import {
  WIDGET_PURPOSES,
  widgetConfigKeys,
  widgetConfigCatalog,
  compactWidgetConfig,
  FRAME_KEYS,
  compactConfigKeys,
} from './widget-config';

/** Read-only tools: screen, catalog, symbols, datasources and tag lookup. */
export const READ_TOOLS: AgentTool[] = [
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
          name: draft.document.screen?.name ?? draft.screen.name,
          ...(draft.document.screen?.description !== undefined
            ? { description: draft.document.screen.description }
            : {}),
          width: draft.document.screen?.width ?? draft.screen.width,
          height: draft.document.screen?.height ?? draft.screen.height,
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
          ...(actions?.length
            ? { actions: orderedActions(actions).map(formatWidgetAction) }
            : {}),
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
      'Every widget type with use, size, compact typed config keys and bindable properties; shared frame keys once. Call before adding new types.',
    args: '{}',
    async run(_args, context) {
      return {
        frameKeys: compactConfigKeys(FRAME_KEYS),
        widgets: (await paletteDefinitions(context)).map((item) => ({
          type: item.type,
          use: purposeOf(item),
          size: `${item.defaultWidth}x${item.defaultHeight}`,
          configKeys: compactWidgetConfig(item.type),
          ...(restrictsBindings(item) ? { bindable: bindableOf(item) } : {}),
        })),
      };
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
      return (await paletteDefinitions(context))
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
    description:
      'Full config types, enums, defaults, meanings, unsupported notes and property schema of a widget type.',
    args: '{type}',
    async run(args, context) {
      const type = reqString(args, 'type', 100).toUpperCase();
      const found = (await paletteDefinitions(context)).find(
        (item) => item.type === type,
      );
      if (!found)
        throw new BadRequestException(`Không có loại widget ${type}.`);
      const configKeys = widgetConfigKeys(type);
      return {
        ...found,
        ...(configKeys
          ? { configKeys, configCatalog: widgetConfigCatalog(type) }
          : {}),
        frameKeys: FRAME_KEYS,
        defaultNote:
          'null means unset; renderer/theme/data supplies the fallback',
      };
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
];
