import { BadRequestException } from '@nestjs/common';
import {
  actionTagReferences,
  htmlTagReferences,
  isBitWriteMode,
  type LegacyAction,
  type LegacyBinding,
  type LegacyWidget,
} from '../../hmi-core';

/**
 * Write limits of a runtime release, derived from the widgets that write each
 * tag (no engineering limits on the tag itself).
 *
 * - A `WRITE`/`TWO_WAY` binding on `value` uses the widget's `config.min` /
 *   `config.max`, converted to tag units by inverting the binding transform
 *   (`ui = tag * multiplier * scale + offset`). A negative factor swaps the
 *   bounds. Bindings with rules or a format cannot be inverted: no limit.
 * - A `WRITE_TAG` action (already in tag units): `set` with a number writes
 *   only that number, `toggle` writes 0 or 1 (or a boolean), `increment` is
 *   bounded by `action.config.min` / `action.config.max`; the `bit-*` modes
 *   keep the other bits of the current value, so they have no limit.
 * - Every other write (another property, a widget without min/max, a
 *   script, an HTML widget, an event handler in `unlimitedTagIds`) has no
 *   limit. Several writers of one tag are merged into the widest range, so a
 *   single writer without a limit leaves the tag unlimited.
 */
export type WriteLimit = { min?: number; max?: number } | null;

/** By tag id; `null` (or no entry) means unlimited. */
export type WriteLimits = Map<string, WriteLimit>;

export const WRITE_LIMIT_MESSAGE =
  'Value is outside the limits of the widgets writing this tag';

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function finite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined;
}

function range(min: number | undefined, max: number | undefined): WriteLimit {
  if (min === undefined && max === undefined) return null;
  return {
    ...(min !== undefined ? { min } : {}),
    ...(max !== undefined ? { max } : {}),
  };
}

/** Widest range covering both; `null` (unlimited) absorbs everything. */
function union(a: WriteLimit, b: WriteLimit): WriteLimit {
  if (!a || !b) return null;
  const min =
    a.min !== undefined && b.min !== undefined
      ? Math.min(a.min, b.min)
      : undefined;
  const max =
    a.max !== undefined && b.max !== undefined
      ? Math.max(a.max, b.max)
      : undefined;
  return range(min, max);
}

const WRITE_BINDING_TYPES = new Set(['WRITE', 'TWO_WAY']);

function isWriteBinding(binding: LegacyBinding): boolean {
  return WRITE_BINDING_TYPES.has(
    (binding.bindingType ?? 'READ').trim().toUpperCase(),
  );
}

function isWriteTagAction(action: LegacyAction): boolean {
  return (
    (action.action ?? action.type ?? '').trim().toUpperCase() === 'WRITE_TAG'
  );
}

/** Widget `config.min/max` in tag units through the inverse binding transform. */
function bindingLimit(
  widget: LegacyWidget,
  binding: LegacyBinding,
): WriteLimit {
  if (binding.property?.trim() !== 'value') return null;
  const config = asRecord(widget.config);
  const uiMin = finite(config.min);
  const uiMax = finite(config.max);
  if (uiMin === undefined && uiMax === undefined) return null;
  const transform = asRecord(binding.transform ?? binding.config);
  if (Array.isArray(transform.rules) && transform.rules.length > 0) return null;
  if (typeof transform.format === 'string' && transform.format) return null;
  const factor =
    (finite(transform.multiplier) ?? 1) * (finite(transform.scale) ?? 1);
  const offset = finite(transform.offset) ?? 0;
  if (factor === 0 || !Number.isFinite(factor)) return null;
  // `+ 0` turns -0 into 0.
  const toTag = (ui: number | undefined) =>
    ui === undefined ? undefined : (ui - offset) / factor + 0;
  return factor > 0
    ? range(toTag(uiMin), toTag(uiMax))
    : range(toTag(uiMax), toTag(uiMin));
}

function actionLimit(action: LegacyAction): WriteLimit {
  const config = asRecord(action.config);
  const mode = typeof config.mode === 'string' ? config.mode : 'set';
  if (mode === 'toggle') return range(0, 1);
  // The written value depends on the other bits of the current value.
  if (isBitWriteMode(mode)) return null;
  const fixed = mode === 'set' ? finite(config.value) : undefined;
  if (fixed !== undefined) return range(fixed, fixed);
  return range(finite(config.min), finite(config.max));
}

export function collectWriteLimits(
  rows: readonly LegacyWidget[],
  unlimitedTagIds: Iterable<string> = [],
): WriteLimits {
  const limits: WriteLimits = new Map();
  const add = (tagId: string, limit: WriteLimit) => {
    limits.set(
      tagId,
      limits.has(tagId) ? union(limits.get(tagId) ?? null, limit) : limit,
    );
  };
  for (const widget of rows) {
    for (const binding of widget.bindings ?? []) {
      if (binding.tagId && isWriteBinding(binding))
        add(binding.tagId, bindingLimit(widget, binding));
    }
    for (const action of widget.actions ?? []) {
      if (action.target && isWriteTagAction(action))
        add(action.target, actionLimit(action));
    }
    // Scripts and HTML widgets write any value.
    const scripts = (widget.actions ?? []).filter(
      (action) => !isWriteTagAction(action),
    );
    for (const tagId of actionTagReferences(scripts).writableTagIds)
      add(tagId, null);
    for (const tagId of htmlTagReferences(widget.config).writableTagIds)
      add(tagId, null);
  }
  for (const tagId of unlimitedTagIds) add(tagId, null);
  return limits;
}

/**
 * The number the drivers write for `value`: they convert strings and booleans
 * too, so those are checked as well. NaN when it is not a number.
 */
function numericValue(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'string' && value.trim()) return Number(value);
  return Number.NaN;
}

/** Values outside the tag's range, or not a number on a limited tag, are refused. */
export function assertWithinWriteLimits(
  limits: WriteLimits,
  tagId: string,
  value: unknown,
): void {
  const limit = limits.get(tagId);
  if (!limit) return;
  const number = numericValue(value);
  if (
    !Number.isFinite(number) ||
    (limit.min !== undefined && number < limit.min) ||
    (limit.max !== undefined && number > limit.max)
  )
    throw new BadRequestException(WRITE_LIMIT_MESSAGE);
}
