import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  MAX_ACTIONS_PER_SOURCE,
  normalizeAction,
  withSortOrder,
} from '../../../common/validation/widget-actions';
import {
  ACTION_TYPES,
  MAX_REPEAT_INTERVAL_MS,
  MAX_WRITE_BIT,
  MIN_REPEAT_INTERVAL_MS,
  MIN_TIMER_INTERVAL_MS,
  NOTIFY_TONES,
  WIDGET_EVENTS,
  WRITE_TAG_MODES,
  isBitWriteMode,
  isNonIntegerDataType,
  normalizeActionType,
  normalizeEventName,
  parseScriptExports,
  sortActions,
  type EventActionType,
} from '../../../hmi-core';
import type {
  ScreenDesignActionDto,
  ScreenDesignWidgetDto,
} from '../../screens/dto/save-screen-design.dto';
import {
  definitions,
  findModel3DWidget,
  findScreen,
  projectScreens,
  type CatalogEntry,
  type ProjectScreen,
} from './agent-tool-data';
import { formatWidgetAction } from './agent-tool-widgets';
import type { AgentTool, AgentToolContext } from './agent-tool.types';
import { findTag, projectTags } from './project-tags';
import {
  objectList,
  oneOf,
  optRecord,
  optString,
  reqString,
  type ToolArgs,
} from './tool-args';
import type { DraftTag } from './agent-draft';

const MAX_ACTION_ITEMS = 50;

const ACTION_CONFIG_HINTS: Record<EventActionType, string> = {
  NAVIGATE_SCREEN: 'target=screenId|name',
  OPEN_POPUP: 'target=screenId|name, config?:{tagMap?}',
  CLOSE_POPUP: 'target?=screenId|name',
  WRITE_TAG: `target=tagId|name, config:{mode?:"${WRITE_TAG_MODES.join('"|"')}", value?, bit?:0..${MAX_WRITE_BIT}}`,
  RUN_SCRIPT:
    'config:{assetId:scriptId|name, function, args?, readTagIds?, writeTagIds?}',
  ACK_ALARMS: 'config?:{alarmIds?}',
  NOTIFY: `config:{message, tone?:"${NOTIFY_TONES.join('"|"')}"}`,
  SET_LANGUAGE: 'config:{locale}',
  FOCUS_3D:
    'target=model3dWidgetId|name, config:{partKey?:key|nodeName, view?:"home", distance?:number, duration?:ms}',
};

const ACTION_DESCRIPTION =
  `Replace or append the action chain of ONE event on a widget (actions:[] + mode:"replace" clears that event). ` +
  `Supports batch via items (max ${MAX_ACTION_ITEMS}). ` +
  `Events: ${WIDGET_EVENTS.join(', ')}. ` +
  `Actions: ${ACTION_TYPES.map((type) => `${type}(${ACTION_CONFIG_HINTS[type]})`).join('; ')}. ` +
  `Event config: TIMER {intervalMs≥${MIN_TIMER_INTERVAL_MS}}, ` +
  `WHILE_PRESSED {intervalMs:${MIN_REPEAT_INTERVAL_MS}..${MAX_REPEAT_INTERVAL_MS}}, ` +
  `VALUE_CHANGE {tagIds?,debounceMs?}, KEY {key}, PART_CLICK {partKey}.`;

interface ProjectScript {
  id: string;
  name: string;
  source: string;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

async function projectScripts(
  context: AgentToolContext,
): Promise<ProjectScript[]> {
  const key = 'scripts';
  if (!context.cache.has(key)) {
    const repo = context.prisma.projectCodeAsset;
    const rows = repo?.findMany
      ? await repo
          .findMany({
            where: {
              projectId: context.draft.screen.projectId,
              kind: 'SCRIPT',
            },
            select: { id: true, name: true, source: true },
            orderBy: { name: 'asc' },
          })
          .catch((error: unknown) => {
            if (
              error instanceof Prisma.PrismaClientKnownRequestError &&
              error.code === 'P2021'
            )
              return [];
            throw error;
          })
      : [];
    context.cache.set(key, rows);
  }
  return context.cache.get(key) as ProjectScript[];
}

async function projectLocales(context: AgentToolContext): Promise<Set<string>> {
  const key = 'locales';
  if (!context.cache.has(key)) {
    const repo = context.prisma.projectLanguage;
    const rows = repo?.findMany
      ? await repo.findMany({
          where: { projectId: context.draft.screen.projectId },
          select: { locale: true },
        })
      : [];
    context.cache.set(
      key,
      new Set(rows.map((row) => row.locale.toLowerCase())),
    );
  }
  return context.cache.get(key) as Set<string>;
}

function findScript(
  scripts: ProjectScript[],
  ref: string,
  label: string,
): ProjectScript {
  const trimmed = ref.trim();
  const byId = scripts.find((script) => script.id === trimmed);
  if (byId) return byId;
  const exact = scripts.find((script) => script.name === trimmed);
  if (exact) return exact;
  const lower = trimmed.toLowerCase();
  const matched = scripts.filter(
    (script) => script.name.trim().toLowerCase() === lower,
  );
  if (matched.length === 1) return matched[0];
  const available = scripts.slice(0, 30).map((script) => script.name);
  throw new BadRequestException(
    available.length
      ? `${label}: không tìm thấy script "${ref}". Script có sẵn: ${available.join(', ')}.`
      : `${label}: không tìm thấy script "${ref}" (dự án chưa có script nào).`,
  );
}

function resolveTagList(
  value: unknown,
  tags: DraftTag[],
  field: string,
  label: string,
  requireWritable = false,
): unknown {
  if (!Array.isArray(value)) return value;
  return value.map((entry, index) => {
    if (typeof entry !== 'string' || !entry.trim())
      throw new BadRequestException(
        `${label}: ${field}[${index}] phải là id hoặc tên tag.`,
      );
    const tag = findTag(tags, entry, `${label}.${field}[${index}]`);
    if (
      requireWritable &&
      !['WRITE', 'READ_WRITE'].includes(tag.access.trim().toUpperCase())
    )
      throw new BadRequestException(
        `${label}: tag "${tag.name}" chỉ đọc, không thể đưa vào ${field}.`,
      );
    return tag.id;
  });
}

function assertWidgetSupportsAction(
  widget: ScreenDesignWidgetDto,
  definition: CatalogEntry | undefined,
  actionType: string,
  label: string,
) {
  const schema = definition?.propertySchema as
    { actions?: unknown } | undefined;
  if (
    Array.isArray(schema?.actions) &&
    !schema.actions.some(
      (allowed) => normalizeActionType(allowed) === actionType,
    )
  )
    throw new BadRequestException(
      `${label}: ${widget.type} không hỗ trợ hành động ${actionType}.`,
    );
}

function validateWriteTagConfig(
  config: Record<string, unknown>,
  tag: DraftTag,
  label: string,
) {
  const mode = config.mode ?? 'set';
  if (isBitWriteMode(mode) && isNonIntegerDataType(tag.dataType))
    throw new BadRequestException(
      `${label}: chế độ "${String(mode)}" cần tag kiểu số nguyên; "${tag.name}" là ${tag.dataType}.`,
    );
  if (mode === 'set') {
    const value = config.value;
    const valid =
      typeof value === 'boolean' ||
      typeof value === 'string' ||
      (typeof value === 'number' && Number.isFinite(value));
    if (!valid)
      throw new BadRequestException(
        `${label}: WRITE_TAG chế độ "set" cần config.value (số hữu hạn, boolean hoặc chuỗi).`,
      );
  }
  if (mode === 'increment' && config.value !== undefined) {
    if (typeof config.value !== 'number' || !Number.isFinite(config.value))
      throw new BadRequestException(
        `${label}: WRITE_TAG chế độ "increment" cần config.value là số hữu hạn (hoặc bỏ trống để mặc định 1).`,
      );
  }
}

async function resolveAction(
  raw: ToolArgs,
  event: string,
  widget: ScreenDesignWidgetDto,
  definition: CatalogEntry | undefined,
  label: string,
  deps: {
    context: AgentToolContext;
    getTags: () => Promise<DraftTag[]>;
    getScreens: () => Promise<ProjectScreen[]>;
    getScripts: () => Promise<ProjectScript[]>;
    getLocales: () => Promise<Set<string>>;
  },
): Promise<ScreenDesignActionDto> {
  const rawType = optString(raw, 'action', 100) ?? reqString(raw, 'type', 100);
  const actionType = normalizeActionType(rawType);
  if (!(ACTION_TYPES as readonly string[]).includes(actionType))
    throw new BadRequestException(
      `${label}: hành động "${rawType}" không hợp lệ (${ACTION_TYPES.join(', ')}).`,
    );
  assertWidgetSupportsAction(widget, definition, actionType, label);

  const rawConfig = optRecord(raw, 'config');
  const config: Record<string, unknown> = rawConfig ? { ...rawConfig } : {};
  let target = optString(raw, 'target', 255) ?? null;

  if (actionType === 'RUN_SCRIPT') {
    const scripts = await deps.getScripts();
    const assetRef = optString(config, 'assetId', 200);
    if (!assetRef) {
      const available = scripts.slice(0, 30).map((script) => script.name);
      throw new BadRequestException(
        `${label}: RUN_SCRIPT cần config.assetId (id hoặc tên script).${available.length ? ` Script có sẵn: ${available.join(', ')}.` : ''}`,
      );
    }
    const asset = findScript(scripts, assetRef, label);
    config.assetId = asset.id;
    const analysis = parseScriptExports(asset.source);
    const exported = analysis.functions.map((fn) => fn.name);
    const fnName = optString(config, 'function', 100)?.trim();
    if (!fnName || !exported.includes(fnName)) {
      const syntaxNote = analysis.syntaxError
        ? ` Lỗi cú pháp dòng ${analysis.syntaxError.line}: ${analysis.syntaxError.message}.`
        : '';
      const availableNote = exported.length
        ? ` Hàm export có sẵn: ${exported.join(', ')}.`
        : ' Script không có hàm export nào.';
      throw new BadRequestException(
        fnName
          ? `${label}: script "${asset.name}" không export hàm "${fnName}".${syntaxNote}${availableNote}`
          : `${label}: RUN_SCRIPT cần config.function.${syntaxNote}${availableNote}`,
      );
    }
    config.function = fnName;
    if (config.readTagIds !== undefined || config.writeTagIds !== undefined) {
      const tags = await deps.getTags();
      if (config.readTagIds !== undefined)
        config.readTagIds = resolveTagList(
          config.readTagIds,
          tags,
          'readTagIds',
          label,
        );
      if (config.writeTagIds !== undefined)
        config.writeTagIds = resolveTagList(
          config.writeTagIds,
          tags,
          'writeTagIds',
          label,
          true,
        );
    }
  }

  if (actionType === 'WRITE_TAG') {
    const tagRef =
      target ?? optString(raw, 'tag', 200) ?? optString(config, 'tag', 200);
    if ('tag' in config && !target) delete config.tag;
    if (!tagRef)
      throw new BadRequestException(
        `${label}: WRITE_TAG cần target (id hoặc tên tag).`,
      );
    const tag = findTag(await deps.getTags(), tagRef, label);
    target = tag.id;
    validateWriteTagConfig(config, tag, label);
  }

  if (actionType === 'NAVIGATE_SCREEN' || actionType === 'OPEN_POPUP') {
    if (!target)
      throw new BadRequestException(
        `${label}: ${actionType} cần target (id hoặc tên màn hình).`,
      );
    target = findScreen(await deps.getScreens(), target, label).id;
    if (actionType === 'OPEN_POPUP' && isPlainObject(config.tagMap)) {
      const tags = await deps.getTags();
      const resolvedMap: Record<string, string> = {};
      for (const [from, to] of Object.entries(config.tagMap)) {
        if (typeof to !== 'string' || !to.trim())
          throw new BadRequestException(
            `${label}: config.tagMap phải ánh xạ tag id/tên sang tag id/tên.`,
          );
        const fromTag = findTag(tags, from, `${label}.tagMap`);
        const toTag = findTag(tags, to, `${label}.tagMap`);
        resolvedMap[fromTag.id] = toTag.id;
      }
      config.tagMap = resolvedMap;
    }
  }

  if (actionType === 'CLOSE_POPUP' && target) {
    target = findScreen(await deps.getScreens(), target, label).id;
  }

  if (actionType === 'FOCUS_3D') {
    if (!target)
      throw new BadRequestException(
        `${label}: FOCUS_3D cần target (id hoặc tên widget MODEL_3D trên màn hình).`,
      );
    target = findModel3DWidget(
      deps.context.draft.widgets,
      target,
      label,
    ).id!;
  }

  if (event === 'VALUE_CHANGE' && config.tagIds !== undefined) {
    config.tagIds = resolveTagList(
      config.tagIds,
      await deps.getTags(),
      'tagIds',
      label,
    );
  }

  const normalized = normalizeAction(
    { event, action: actionType, target, config },
    'widget',
    label,
  );

  if (actionType === 'SET_LANGUAGE') {
    const locales = await deps.getLocales();
    if (
      locales.size &&
      !locales.has(String(normalized.config.locale).toLowerCase())
    )
      throw new BadRequestException(
        `${label}: locale "${String(normalized.config.locale)}" không có trong dự án (có: ${[...locales].join(', ')}).`,
      );
  }

  return {
    event: normalized.event,
    action: normalized.action,
    ...(normalized.target ? { target: normalized.target } : {}),
    config: normalized.config,
  };
}

/** Tools that manage widget event action chains. */
export const ACTION_TOOLS: AgentTool[] = [
  {
    name: 'set_widget_actions',
    kind: 'propose',
    description: ACTION_DESCRIPTION,
    args: '{widgetId,event,actions:[{action,target?,config?}],mode?:"replace"|"append"} | {items:[{widgetId,event,actions,mode?}]}',
    async run(args, context) {
      const isBatch = args.items !== undefined && args.items !== null;
      const items = objectList(args, 'items', MAX_ACTION_ITEMS);
      const catalog = new Map(
        (await definitions(context)).map((item) => [item.type, item]),
      );

      let tagsPromise: Promise<DraftTag[]> | undefined;
      let screensPromise: Promise<ProjectScreen[]> | undefined;
      let scriptsPromise: Promise<ProjectScript[]> | undefined;
      let localesPromise: Promise<Set<string>> | undefined;
      const deps = {
        context,
        getTags: () => (tagsPromise ??= projectTags(context)),
        getScreens: () => (screensPromise ??= projectScreens(context)),
        getScripts: () => (scriptsPromise ??= projectScripts(context)),
        getLocales: () => (localesPromise ??= projectLocales(context)),
      };

      const staged = new Map<string, ScreenDesignActionDto[]>();
      const planned: {
        widget: ScreenDesignWidgetDto;
        event: string;
      }[] = [];

      for (const [index, item] of items.entries()) {
        const label = isBatch ? `items[${index}]` : 'set_widget_actions';
        const widget = context.draft.widget(reqString(item, 'widgetId', 200));
        const rawEvent = reqString(item, 'event', 100);
        const event = normalizeEventName(rawEvent);
        if (!(WIDGET_EVENTS as readonly string[]).includes(event))
          throw new BadRequestException(
            `${label}: sự kiện "${rawEvent}" không hợp lệ (${WIDGET_EVENTS.join(', ')}).`,
          );
        const mode = oneOf(
          item,
          'mode',
          ['replace', 'append'] as const,
          'replace',
        );
        const rawActions = item.actions;
        if (!Array.isArray(rawActions))
          throw new BadRequestException(
            `${label}: "actions" phải là mảng đối tượng.`,
          );
        if (rawActions.length > MAX_ACTIONS_PER_SOURCE)
          throw new BadRequestException(
            `${label}: tối đa ${MAX_ACTIONS_PER_SOURCE} hành động mỗi widget.`,
          );

        const definition = catalog.get(widget.type.toUpperCase());
        const resolved: ScreenDesignActionDto[] = [];
        for (const [actionIndex, entry] of rawActions.entries()) {
          const actionLabel = `${label}.actions[${actionIndex}]`;
          if (!isPlainObject(entry))
            throw new BadRequestException(`${actionLabel} phải là đối tượng.`);
          resolved.push(
            await resolveAction(
              entry,
              event,
              widget,
              definition,
              actionLabel,
              deps,
            ),
          );
        }

        const current =
          staged.get(widget.id!) ?? structuredClone(widget.actions ?? []);
        const others = current.filter(
          (existing) => normalizeEventName(existing.event) !== event,
        );
        const sameEvent = sortActions(
          current.filter(
            (existing) => normalizeEventName(existing.event) === event,
          ),
        );
        const nextForEvent = withSortOrder([
          ...(mode === 'append'
            ? sameEvent.map((existing) => ({
                ...existing,
                event,
                sortOrder: undefined,
              }))
            : []),
          ...resolved.map((action) => ({ ...action, sortOrder: undefined })),
        ]);
        const combined = [...others, ...nextForEvent];
        if (combined.length > MAX_ACTIONS_PER_SOURCE)
          throw new BadRequestException(
            `${label}: widget "${widget.name}" vượt quá ${MAX_ACTIONS_PER_SOURCE} hành động.`,
          );
        staged.set(widget.id!, combined);
        planned.push({ widget, event });
      }

      for (const [widgetId, actions] of staged)
        context.draft.widget(widgetId).actions = actions;

      const results = planned.map(({ widget, event }) => ({
        widgetId: widget.id!,
        widget: widget.name,
        event,
        actions: sortActions(
          (widget.actions ?? []).filter(
            (action) => normalizeEventName(action.event) === event,
          ),
        ).map(formatWidgetAction),
      }));

      return isBatch ? { items: results } : results[0];
    },
  },
];
