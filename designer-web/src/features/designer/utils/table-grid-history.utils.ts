/*
 * Undo / redo of the table editor draft. Every edit pushes the previous draft;
 * edits of one `group` (typing in one cell, dragging one edge) that follow
 * each other closely merge into a single step.
 */

export interface DraftHistory<T> {
  past: T[]
  present: T
  future: T[]
  /** Group of the last edit (undefined after undo / redo). */
  group?: string
  /** Time of the last edit (ms). */
  at: number
}

/** Steps kept in the history. */
export const DRAFT_HISTORY_LIMIT = 100
/** Pause after which an edit of the same group starts a new step. */
export const DRAFT_HISTORY_GROUP_MS = 1000

export function createDraftHistory<T>(present: T): DraftHistory<T> {
  return { past: [], present, future: [], at: 0 }
}

/** History after an edit to `next` at `now` (ms); unchanged when `next` is the current draft. */
export function pushDraft<T>(
  history: DraftHistory<T>,
  next: T,
  group?: string,
  now: number = Date.now(),
): DraftHistory<T> {
  if (Object.is(next, history.present)) return history
  const merge = group !== undefined && group === history.group && now - history.at < DRAFT_HISTORY_GROUP_MS
  return {
    past: merge ? history.past : [...history.past, history.present].slice(-DRAFT_HISTORY_LIMIT),
    present: next,
    future: [],
    group,
    at: now,
  }
}

export function undoDraft<T>(history: DraftHistory<T>): DraftHistory<T> {
  const previous = history.past.at(-1)
  if (history.past.length === 0) return history
  return {
    past: history.past.slice(0, -1),
    present: previous as T,
    future: [history.present, ...history.future],
    at: 0,
  }
}

export function redoDraft<T>(history: DraftHistory<T>): DraftHistory<T> {
  if (history.future.length === 0) return history
  const [next, ...rest] = history.future
  return { past: [...history.past, history.present], present: next, future: rest, at: 0 }
}
