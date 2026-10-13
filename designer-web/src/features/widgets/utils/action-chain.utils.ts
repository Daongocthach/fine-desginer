import { sortActions } from './event-actions.utils'
import type { WidgetAction } from '../types'

export type ActionChainResult =
  | { status: 'done' }
  /** An action declined to continue (e.g. the operator cancelled a write confirmation). */
  | { status: 'cancelled'; index: number }
  | { status: 'failed'; index: number; error: unknown }

/**
 * Runs the actions of one event in `sortOrder`, one after the other: an action
 * starts when the previous one finished. An action that throws (or rejects)
 * stops the chain with `failed`; one that returns `false` stops it with
 * `cancelled`.
 */
export async function runActionChain(
  actions: readonly WidgetAction[],
  execute: (action: WidgetAction, index: number) => Promise<boolean | void> | boolean | void,
): Promise<ActionChainResult> {
  const ordered = sortActions(actions)
  for (const [index, action] of ordered.entries()) {
    try {
      if ((await execute(action, index)) === false) return { status: 'cancelled', index }
    } catch (error) {
      return { status: 'failed', index, error }
    }
  }
  return { status: 'done' }
}

/**
 * Per key (e.g. widget + event): at most one run in progress and one waiting.
 * A new request while one is running replaces the waiting one, so a burst of
 * clicks runs the current chain and then the latest click, never piles up.
 */
export function createEventQueue() {
  const slots = new Map<string, { running: boolean; next?: () => Promise<unknown> }>()
  const drain = async (key: string, run: () => Promise<unknown>) => {
    const slot = slots.get(key) ?? { running: false }
    slots.set(key, slot)
    slot.running = true
    let current: (() => Promise<unknown>) | undefined = run
    while (current) {
      try {
        await current()
      } catch {
        /* Each run reports its own errors. */
      }
      current = slot.next
      slot.next = undefined
    }
    slot.running = false
    slots.delete(key)
  }
  return {
    /** Starts `run` now, or keeps it as the waiting run of `key`. */
    enqueue(key: string, run: () => Promise<unknown>) {
      const slot = slots.get(key)
      if (slot?.running) {
        slot.next = run
        return
      }
      void drain(key, run)
    },
    /** True while a run of `key` is in progress. */
    busy(key: string) {
      return slots.get(key)?.running === true
    },
  }
}
