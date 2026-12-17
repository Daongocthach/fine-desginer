import { BadRequestException, Injectable } from '@nestjs/common';
import { ProjectPermission } from '../../../common/enums/project-permission.enum';
import { PrismaService } from '../../../database/prisma.service';
import {
  ACTION_TYPES,
  normalizeActionType,
  normalizeEventName,
  SCREEN_EVENTS,
} from '../../../hmi-core';
import type { EventHandlerDto } from '../../event-handlers/dto/event-handler.dto';
import { EventHandlersService } from '../../event-handlers/event-handlers.service';
import { isObject } from '../mcp-access';
import { matchCodeAsset, matchNamedRef, type NamedRef } from './project-refs';
import {
  screenIdSchema,
  type McpProjectTool,
  type McpProjectToolGroup,
} from './project-tool.types';

const MAX_SCREEN_HANDLERS = 50;

interface RefLookups {
  scripts: () => Promise<Array<{ id: string; kind: string; name: string }>>;
  tags: () => Promise<NamedRef[]>;
  screens: () => Promise<NamedRef[]>;
  model3dWidgets: () => Promise<NamedRef[]>;
}

function makeLookups(
  prisma: PrismaService,
  projectId: string,
  screenId: string,
): RefLookups {
  let scriptsCache:
    Promise<Array<{ id: string; kind: string; name: string }>> | undefined;
  let tagsCache: Promise<NamedRef[]> | undefined;
  let screensCache: Promise<NamedRef[]> | undefined;
  let model3dCache: Promise<NamedRef[]> | undefined;
  return {
    scripts: () =>
      (scriptsCache ??= prisma.projectCodeAsset.findMany({
        where: { projectId, kind: 'SCRIPT' },
        select: { id: true, kind: true, name: true },
        orderBy: { name: 'asc' },
      })),
    tags: () =>
      (tagsCache ??= prisma.tag.findMany({
        where: { projectId },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      })),
    screens: () =>
      (screensCache ??= prisma.screen.findMany({
        where: { projectId },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      })),
    model3dWidgets: () =>
      (model3dCache ??= prisma.widget.findMany({
        where: { screenId, type: 'MODEL_3D' },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      })),
  };
}

async function resolveTagIdList(
  raw: unknown,
  field: string,
  label: string,
  lookups: RefLookups,
): Promise<string[] | undefined> {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw))
    throw new BadRequestException(`${label}: ${field} phải là mảng.`);
  const tags = await lookups.tags();
  return raw.map((item, idx) => {
    if (typeof item !== 'string' || !item.trim())
      throw new BadRequestException(
        `${label}: ${field}[${idx}] phải là id hoặc tên tag.`,
      );
    return matchNamedRef(tags, item, 'tag').id;
  });
}

async function resolveActionItem(
  raw: unknown,
  event: string,
  index: number,
  lookups: RefLookups,
): Promise<EventHandlerDto> {
  const label = `Action #${index + 1}`;
  if (!isObject(raw)) throw new BadRequestException(`${label} phải là object.`);
  if (typeof raw.action !== 'string' || !raw.action.trim())
    throw new BadRequestException(`${label}: thiếu "action".`);
  const action = normalizeActionType(raw.action);
  if (raw.config !== undefined && raw.config !== null && !isObject(raw.config))
    throw new BadRequestException(`${label}: "config" phải là object.`);
  const config: Record<string, unknown> = isObject(raw.config)
    ? { ...raw.config }
    : {};
  let target =
    typeof raw.target === 'string' && raw.target.trim()
      ? raw.target.trim()
      : undefined;

  if (action === 'RUN_SCRIPT') {
    const scriptRef =
      (typeof config.assetId === 'string' && config.assetId.trim()) ||
      (typeof config.script === 'string' && config.script.trim()) ||
      target;
    if (!scriptRef)
      throw new BadRequestException(
        `${label}: RUN_SCRIPT cần config.assetId (hoặc config.script / target) là id hoặc tên script.`,
      );
    const script = matchCodeAsset(await lookups.scripts(), scriptRef, 'SCRIPT');
    config.assetId = script.id;
    delete config.script;
    target = undefined;
    if (config.readTagIds !== undefined)
      config.readTagIds = await resolveTagIdList(
        config.readTagIds,
        'readTagIds',
        label,
        lookups,
      );
    if (config.writeTagIds !== undefined)
      config.writeTagIds = await resolveTagIdList(
        config.writeTagIds,
        'writeTagIds',
        label,
        lookups,
      );
  } else if (action === 'WRITE_TAG' && target) {
    target = matchNamedRef(await lookups.tags(), target, 'tag').id;
  } else if (
    (action === 'NAVIGATE_SCREEN' || action === 'OPEN_POPUP') &&
    target
  ) {
    target = matchNamedRef(await lookups.screens(), target, 'màn hình').id;
    if (action === 'OPEN_POPUP' && isObject(config.tagMap)) {
      const tags = await lookups.tags();
      const resolvedMap: Record<string, string> = {};
      for (const [param, tagRef] of Object.entries(config.tagMap)) {
        if (typeof tagRef !== 'string' || !tagRef.trim())
          throw new BadRequestException(
            `${label}: config.tagMap.${param} phải là id hoặc tên tag.`,
          );
        resolvedMap[param] = matchNamedRef(tags, tagRef, 'tag').id;
      }
      config.tagMap = resolvedMap;
    }
  } else if (action === 'FOCUS_3D' && target) {
    target = matchNamedRef(
      await lookups.model3dWidgets(),
      target,
      'widget MODEL_3D',
    ).id;
  }

  return {
    event,
    action,
    ...(target ? { target } : {}),
    config,
    sortOrder: index,
  };
}

/** MCP tools for reading and replacing screen-level event handler chains. */
@Injectable()
export class ScreenEventProjectTools implements McpProjectToolGroup {
  readonly tools: readonly McpProjectTool[];

  constructor(
    private readonly prisma: PrismaService,
    private readonly eventHandlers: EventHandlersService,
  ) {
    this.tools = [this.getScreenEventsTool(), this.setScreenEventsTool()];
  }

  private getScreenEventsTool(): McpProjectTool {
    return {
      name: 'get_screen_events',
      description:
        'Đọc các sự kiện cấp màn hình (SCREEN_OPEN, SCREEN_CLOSE, TIMER, CONNECTION_LOST/RESTORED, ALARM_RAISED/CLEARED) và chuỗi action của từng sự kiện.',
      scope: 'read',
      permission: ProjectPermission.VIEW,
      target: 'screen',
      inputSchema: {
        type: 'object',
        properties: { screenId: screenIdSchema },
        required: ['screenId'],
      },
      run: async (ctx) => {
        const screenId = ctx.screenId!;
        const handlers = await this.eventHandlers.list(ctx.projectId, screenId);
        const scriptIds = [
          ...new Set(
            handlers
              .filter((h) => h.action === 'RUN_SCRIPT' && isObject(h.config))
              .map((h) => (h.config as Record<string, unknown>).assetId)
              .filter(
                (id): id is string => typeof id === 'string' && Boolean(id),
              ),
          ),
        ];
        const scriptNames = scriptIds.length
          ? new Map(
              (
                await this.prisma.projectCodeAsset.findMany({
                  where: { id: { in: scriptIds }, projectId: ctx.projectId },
                  select: { id: true, name: true },
                })
              ).map((item) => [item.id, item.name]),
            )
          : new Map<string, string>();
        const events: Record<string, Array<Record<string, unknown>>> = {};
        for (const handler of handlers) {
          const config = isObject(handler.config) ? handler.config : {};
          const assetId =
            handler.action === 'RUN_SCRIPT' &&
            typeof config.assetId === 'string'
              ? config.assetId
              : undefined;
          const scriptName = assetId ? scriptNames.get(assetId) : undefined;
          const list = (events[handler.event] ??= []);
          list.push({
            id: handler.id,
            action: handler.action,
            target: handler.target,
            config,
            ...(scriptName ? { scriptName } : {}),
            sortOrder: handler.sortOrder,
          });
        }
        return {
          screenId,
          supportedEvents: SCREEN_EVENTS,
          events,
        };
      },
    };
  }

  private setScreenEventsTool(): McpProjectTool {
    return {
      name: 'set_screen_events',
      description:
        'Thay toàn bộ chuỗi action của một sự kiện màn hình (giữ nguyên các sự kiện khác). RUN_SCRIPT nhận tên/id script; WRITE_TAG nhận tên/id tag; NAVIGATE_SCREEN/OPEN_POPUP nhận tên/id màn hình; FOCUS_3D nhận tên/id widget MODEL_3D trên màn hình.',
      scope: 'write',
      permission: ProjectPermission.EDIT,
      target: 'screen',
      changeScopes: ['screens', 'code'],
      inputSchema: {
        type: 'object',
        properties: {
          screenId: screenIdSchema,
          event: {
            type: 'string',
            enum: [...SCREEN_EVENTS],
            description: 'Tên sự kiện màn hình.',
          },
          actions: {
            type: 'array',
            description:
              'Chuỗi action thay thế cho sự kiện này (mảng rỗng để xóa hết action của sự kiện).',
            items: {
              type: 'object',
              properties: {
                action: {
                  type: 'string',
                  enum: [...ACTION_TYPES],
                },
                target: {
                  type: 'string',
                  description:
                    'Tag (WRITE_TAG), màn hình (NAVIGATE_SCREEN/OPEN_POPUP), widget MODEL_3D (FOCUS_3D), hoặc script (RUN_SCRIPT). Nhận id hoặc tên.',
                },
                config: {
                  type: 'object',
                  description:
                    'RUN_SCRIPT: { assetId|script, function, args?, readTagIds?, writeTagIds? }; TIMER: { intervalMs }; WRITE_TAG: { mode, value?, bit? }; NOTIFY: { message, tone? }; SET_LANGUAGE: { locale }; ACK_ALARMS/ALARM_*: { alarmIds? }; FOCUS_3D: { partKey?: key|nodeName, view?: "home", distance?: number, duration?: ms }.',
                },
              },
              required: ['action'],
            },
          },
        },
        required: ['screenId', 'event', 'actions'],
      },
      run: async (ctx, args) => {
        const screenId = ctx.screenId!;
        const event = normalizeEventName(args.event);
        if (!(SCREEN_EVENTS as readonly string[]).includes(event))
          throw new BadRequestException(
            `Sự kiện "${String(args.event ?? '')}" không hợp lệ (${SCREEN_EVENTS.join(', ')}).`,
          );
        if (!Array.isArray(args.actions))
          throw new BadRequestException('"actions" phải là mảng.');
        const existing = await this.eventHandlers.list(ctx.projectId, screenId);
        const kept: EventHandlerDto[] = existing
          .filter((handler) => normalizeEventName(handler.event) !== event)
          .map((handler) => ({
            id: handler.id,
            event: handler.event,
            action: handler.action,
            ...(handler.target ? { target: handler.target } : {}),
            config: isObject(handler.config) ? handler.config : {},
            sortOrder: handler.sortOrder,
          }));
        if (kept.length + args.actions.length > MAX_SCREEN_HANDLERS)
          throw new BadRequestException(
            `Tổng số event handler của màn hình vượt quá ${MAX_SCREEN_HANDLERS}.`,
          );
        const lookups = makeLookups(this.prisma, ctx.projectId, screenId);
        const nextActions: EventHandlerDto[] = [];
        for (let i = 0; i < args.actions.length; i += 1) {
          nextActions.push(
            await resolveActionItem(args.actions[i], event, i, lookups),
          );
        }
        const handlers = [...kept, ...nextActions];
        const saved = await this.eventHandlers
          .replace(ctx.projectId, { screenId, handlers })
          .catch((error: unknown) => {
            throw relabelHandlerError(error, handlers, kept.length, event);
          });
        return {
          screenId,
          event,
          actions: saved
            .filter((handler) => normalizeEventName(handler.event) === event)
            .map((handler) => ({
              id: handler.id,
              action: handler.action,
              target: handler.target,
              config: handler.config,
              sortOrder: handler.sortOrder,
            })),
        };
      },
    };
  }
}

/**
 * The service numbers handlers across every event of the screen ("Event
 * handler 3"); restate the position relative to the event the caller set.
 */
export function relabelHandlerError(
  error: unknown,
  handlers: readonly EventHandlerDto[],
  keptCount: number,
  event: string,
): unknown {
  if (!(error instanceof BadRequestException)) return error;
  const response = error.getResponse();
  const raw = isObject(response) ? response.message : response;
  const messages = (Array.isArray(raw) ? raw : [raw]).map(String);
  const relabeled = messages.map((message) =>
    message.replace(/Event handler (\d+)/g, (match, n: string) => {
      const index = Number(n) - 1;
      if (index >= keptCount && index < handlers.length)
        return `Action ${index - keptCount + 1} của sự kiện ${event}`;
      const other = handlers[index];
      return other
        ? `Handler có sẵn của sự kiện ${normalizeEventName(other.event)}`
        : match;
    }),
  );
  return new BadRequestException(relabeled.join('; '));
}
