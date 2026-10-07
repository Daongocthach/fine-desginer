import { BadRequestException } from '@nestjs/common';
import type { LegacyAction, LegacyBinding, LegacyWidget } from '../../hmi-core';

/**
 * Write limits of a runtime release, derived from the widgets that write each
 * tag (no engineering limits on the tag itself).
 *
 * - A `WRITE`/`TWO_WAY` binding on `value` uses the widget's `config.min` /
 *   `config.max`, converted to tag units by inverting the binding transform
 *   (`ui = tag * multiplier * scale + offset`). A negative factor swaps the
 *   bounds. Bindings with rules or a format cannot be inverted: no limit.
 * - A `WRITE_TAG` action uses `action.config.min` / `action.config.max`
 *   (already in tag units).
 * - Every other write (another property, a widget without min/max) has no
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
  return range(finite(config.min), finite(config.max));
}

export function collectWriteLimits(rows: readonly LegacyWidget[]): WriteLimits {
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
  }
  return limits;
}

/** Numbers outside the tag's range are refused; booleans and strings are not checked. */
export function assertWithinWriteLimits(
  limits: WriteLimits,
  tagId: string,
  value: unknown,
): void {
  if (typeof value !== 'number') return;
  const limit = limits.get(tagId);
  if (!limit) return;
  if (
    Number.isNaN(value) ||
    (limit.min !== undefined && value < limit.min) ||
    (limit.max !== undefined && value > limit.max)
  )
    throw new BadRequestException(WRITE_LIMIT_MESSAGE);
}
