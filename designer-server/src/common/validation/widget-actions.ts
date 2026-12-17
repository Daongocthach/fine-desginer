import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ACTION_TYPES,
  MIN_TIMER_INTERVAL_MS,
  normalizeActionType,
  normalizeEventName,
  parseScriptExports,
  popupTagMapOf,
  popupTagMapProblem,
  runScriptTarget,
  SCREEN_EVENTS,
  WIDGET_EVENTS,
  type ActionLike,
} from '../../hmi-core';
import {
  assertScadaReferences,
  normalizeScadaConfig,
} from './widget-action-configs';

export type ActionScope = 'widget' | 'screen';

export const MAX_ACTIONS_PER_SOURCE = 500;
export const MAX_SCRIPT_TAGS = 100;
export const MAX_SCRIPT_ARGS_LENGTH = 10_000;
export const MAX_TIMER_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const MAX_DEBOUNCE_MS = 60_000;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FUNCTION_NAME_RE = /^[A-Za-z_$][\w$]{0,99}$/;

const EVENTS_BY_SCOPE: Record<ActionScope, readonly string[]> = {
  widget: WIDGET_EVENTS,
  screen: SCREEN_EVENTS,
};

export interface NormalizedAction {
  event: string;
  action: string;
  target: string | null;
  config: Record<string, unknown>;
}

function plainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function uuidArray(
  value: unknown,
  field: string,
  label: string,
): string[] | undefined {
  if (value === undefined || value === null) return undefined;
  if (
    !Array.isArray(value) ||
    value.length > MAX_SCRIPT_TAGS ||
    !value.every((id) => typeof id === 'string' && UUID_RE.test(id))
  )
    throw new BadRequestException(
      `${label}: ${field} must be an array of at most ${MAX_SCRIPT_TAGS} tag ids`,
    );
  return [...new Set(value as string[])];
}

function integer(
  value: unknown,
  field: string,
  label: string,
  min: number,
  max: number,
): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < min ||
    value > max
  )
    throw new BadRequestException(
      `${label}: ${field} must be an integer between ${min} and ${max}`,
    );
  return value;
}

/**
 * Normalizes one action (event/action names upper-case, aliases resolved) and
 * checks its shape: the event is allowed for the scope, the action is known,
 * and RUN_SCRIPT / VALUE_CHANGE / TIMER / WHILE_PRESSED / WRITE_TAG / alarm /
 * NOTIFY / SET_LANGUAGE configs are well formed. References
 * (assets, functions, tags) are checked by `assertActionReferences`.
 */
export function normalizeAction(
  input: ActionLike,
  scope: ActionScope,
  label = 'Action',
): NormalizedAction {
  const event = normalizeEventName(input.event);
  const action = normalizeActionType(input.action ?? input.type);
  if (!EVENTS_BY_SCOPE[scope].includes(event))
    throw new BadRequestException(
      `${label}: event "${String(input.event)}" is not supported (${EVENTS_BY_SCOPE[scope].join(', ')})`,
    );
  if (!(ACTION_TYPES as readonly string[]).includes(action))
    throw new BadRequestException(
      `${label}: action "${String(input.action ?? input.type)}" is not supported (${ACTION_TYPES.join(', ')})`,
    );
  if (
    input.config !== undefined &&
    input.config !== null &&
    !plainObject(input.config)
  )
    throw new BadRequestException(`${label}: config must be an object`);
  const config: Record<string, unknown> = {
    ...((input.config as Record<string, unknown> | undefined) ?? {}),
  };
  const target =
    typeof input.target === 'string' && input.target.trim()
      ? input.target.trim()
      : null;

  if (action === 'RUN_SCRIPT') {
    if (typeof config.assetId !== 'string' || !UUID_RE.test(config.assetId))
      throw new BadRequestException(
        `${label}: RUN_SCRIPT needs config.assetId (a script of the project)`,
      );
    if (
      typeof config.function !== 'string' ||
      !FUNCTION_NAME_RE.test(config.function)
    )
      throw new BadRequestException(
        `${label}: RUN_SCRIPT needs config.function (an exported function name)`,
      );
    if (config.args !== undefined && config.args !== null) {
      if (!plainObject(config.args))
        throw new BadRequestException(
          `${label}: config.args must be an object`,
        );
      let json: string;
      try {
        json = JSON.stringify(config.args);
      } catch {
        throw new BadRequestException(`${label}: config.args must be JSON`);
      }
      if (json.length > MAX_SCRIPT_ARGS_LENGTH)
        throw new BadRequestException(
          `${label}: config.args must be at most ${MAX_SCRIPT_ARGS_LENGTH} characters of JSON`,
        );
    }
    const readTagIds = uuidArray(config.readTagIds, 'readTagIds', label);
    const writeTagIds = uuidArray(config.writeTagIds, 'writeTagIds', label);
    if (readTagIds) config.readTagIds = readTagIds;
    if (writeTagIds) config.writeTagIds = writeTagIds;
  }
  if (action === 'WRITE_TAG' && !target)
    throw new BadRequestException(`${label}: WRITE_TAG needs a target tag`);
  if (action === 'FOCUS_3D' && !target)
    throw new BadRequestException(
      `${label}: FOCUS_3D needs a target MODEL_3D widget`,
    );
  if (action === 'OPEN_POPUP') {
    const problem = popupTagMapProblem(config);
    if (problem) throw new BadRequestException(`${label}: ${problem}`);
    const tagMap = popupTagMapOf(config);
    if (tagMap) config.tagMap = tagMap;
    else delete config.tagMap;
  }

  if (event === 'VALUE_CHANGE') {
    const tagIds = uuidArray(config.tagIds, 'tagIds', label);
    if (tagIds) config.tagIds = tagIds;
    integer(config.debounceMs, 'debounceMs', label, 0, MAX_DEBOUNCE_MS);
  }
  if (event === 'TIMER') {
    if (
      integer(
        config.intervalMs,
        'intervalMs',
        label,
        MIN_TIMER_INTERVAL_MS,
        MAX_TIMER_INTERVAL_MS,
      ) === undefined
    )
      throw new BadRequestException(
        `${label}: TIMER needs config.intervalMs (at least ${MIN_TIMER_INTERVAL_MS} ms)`,
      );
  }
  normalizeScadaConfig(event, action, config, label);
  return { event, action, target, config };
}

/** Assigns `sortOrder` 0..n-1 within each event, following the given order (an explicit `sortOrder` wins). */
export function withSortOrder<T extends { event: string; sortOrder?: number }>(
  actions: readonly T[],
): Array<T & { sortOrder: number }> {
  const groups = new Map<string, Array<{ action: T; index: number }>>();
  actions.forEach((action, index) =>
    groups.set(action.event, [
      ...(groups.get(action.event) ?? []),
      { action, index },
    ]),
  );
  const orders = new Map<number, number>();
  for (const group of groups.values()) {
    group
      .sort(
        (a, b) =>
          (a.action.sortOrder ?? a.index) - (b.action.sortOrder ?? b.index) ||
          a.index - b.index,
      )
      .forEach((item, position) => orders.set(item.index, position));
  }
  return actions.map((action, index) => ({
    ...action,
    sortOrder: orders.get(index) ?? 0,
  }));
}

type Db = Pick<
  Prisma.TransactionClient,
  'projectCodeAsset' | 'tag' | 'projectLanguage'
>;

export interface ActionToCheck extends NormalizedAction {
  label: string;
  /** Unchanged since the last save: a missing asset/function was accepted then (force save) and is only a warning now. */
  unchanged?: boolean;
}

/**
 * Checks what actions reference: RUN_SCRIPT assets are SCRIPT code of the same
 * project and export the function; tags the script declares belong to the
 * project, and `writeTagIds` are writable; SET_LANGUAGE locales and WRITE_TAG
 * bit-mode tags (see assertScadaReferences).
 */
export async function assertActionReferences(
  db: Db,
  projectId: string,
  actions: readonly ActionToCheck[],
) {
  await assertPopupTagMapReferences(db, projectId, actions);
  await assertScadaReferences(db, projectId, actions);
  const scripts = actions.filter((action) => action.action === 'RUN_SCRIPT');
  if (!scripts.length) return;
  const assetIds = [
    ...new Set(
      scripts
        .filter((action) => !action.unchanged)
        .map((action) => String(action.config.assetId)),
    ),
  ];
  const assets = assetIds.length
    ? await db.projectCodeAsset.findMany({
        where: { id: { in: assetIds }, projectId, kind: 'SCRIPT' },
        select: { id: true, name: true, source: true },
      })
    : [];
  const exportsById = new Map(
    assets.map((asset) => [
      asset.id,
      { name: asset.name, analysis: parseScriptExports(asset.source) },
    ]),
  );
  for (const action of scripts) {
    if (action.unchanged) continue;
    const target = runScriptTarget(action);
    const asset = target && exportsById.get(target.assetId);
    if (!target || !asset)
      throw new BadRequestException(
        `${action.label}: config.assetId must reference a script of the same project`,
      );
    if (!asset.analysis.functions.some((fn) => fn.name === target.function))
      throw new BadRequestException(
        `${action.label}: script "${asset.name}" does not export a function "${target.function}"`,
      );
  }

  const read = new Set<string>();
  const write = new Set<string>();
  for (const action of scripts) {
    if (action.unchanged) continue;
    ((action.config.readTagIds as string[] | undefined) ?? []).forEach((id) =>
      read.add(id),
    );
    ((action.config.writeTagIds as string[] | undefined) ?? []).forEach((id) =>
      write.add(id),
    );
  }
  const tagIds = [...new Set([...read, ...write])];
  if (!tagIds.length) return;
  const tags = await db.tag.findMany({
    where: { id: { in: tagIds }, projectId },
    select: { id: true, access: true },
  });
  const byId = new Map(tags.map((tag) => [tag.id, tag]));
  for (const id of tagIds)
    if (!byId.has(id))
      throw new BadRequestException(
        `Script tag ${id} is not a tag of this project`,
      );
  for (const id of write) {
    if (
      !['WRITE', 'READ_WRITE'].includes(
        byId.get(id)!.access.trim().toUpperCase(),
      )
    )
      throw new BadRequestException(
        `Script tag ${id} is read-only and cannot be in writeTagIds`,
      );
  }
}

/** Same RUN_SCRIPT reference (asset, function) and tag lists as before. */
export function sameScriptReference(
  a: { action: string; config: unknown },
  b: { action: string; config: unknown } | undefined,
): boolean {
  if (
    !b ||
    normalizeActionType(a.action) !== 'RUN_SCRIPT' ||
    normalizeActionType(b.action) !== 'RUN_SCRIPT'
  )
    return false;
  const left = (a.config ?? {}) as Record<string, unknown>;
  const right = (b.config ?? {}) as Record<string, unknown>;
  return (
    left.assetId === right.assetId &&
    left.function === right.function &&
    JSON.stringify(left.readTagIds ?? []) ===
      JSON.stringify(right.readTagIds ?? []) &&
    JSON.stringify(left.writeTagIds ?? []) ===
      JSON.stringify(right.writeTagIds ?? [])
  );
}

/** Tags an OPEN_POPUP passes to a parameterized popup (`config.tagMap` values) belong to the project. */
async function assertPopupTagMapReferences(
  db: Db,
  projectId: string,
  actions: readonly ActionToCheck[],
) {
  const ids = new Set<string>();
  for (const action of actions) {
    if (action.action !== 'OPEN_POPUP') continue;
    for (const id of Object.values(popupTagMapOf(action.config) ?? {}))
      ids.add(id);
  }
  if (!ids.size) return;
  const tags = await db.tag.findMany({
    where: { id: { in: [...ids] }, projectId },
    select: { id: true },
  });
  const found = new Set(tags.map((tag) => tag.id.toLowerCase()));
  for (const id of ids)
    if (!found.has(id))
      throw new BadRequestException(
        `Popup parameter tag ${id} is not a tag of this project`,
      );
}
