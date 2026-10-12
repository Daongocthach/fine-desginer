import { describe, expect, it } from 'vitest'
import {
  createDraftHistory,
  DRAFT_HISTORY_GROUP_MS,
  DRAFT_HISTORY_LIMIT,
  pushDraft,
  redoDraft,
  undoDraft,
} from './table-grid-history.utils'

describe('table grid draft history', () => {
  it('undoes and redoes separate edits', () => {
    let history = createDraftHistory('a')
    history = pushDraft(history, 'b', undefined, 1000)
    history = pushDraft(history, 'c', undefined, 5000)
    history = undoDraft(history)
    expect(history.present).toBe('b')
    history = undoDraft(history)
    expect(history.present).toBe('a')
    expect(undoDraft(history)).toBe(history)
    history = redoDraft(redoDraft(history))
    expect(history.present).toBe('c')
    expect(redoDraft(history)).toBe(history)
  })

  it('merges close edits of one group into a single step', () => {
    let history = createDraftHistory('')
    history = pushDraft(history, 'P', 'cell:1', 1000)
    history = pushDraft(history, 'Pu', 'cell:1', 1200)
    history = pushDraft(history, 'Pump', 'cell:1', 1400)
    expect(history.past).toEqual([''])
    // Another group, or a pause, starts a new step.
    history = pushDraft(history, 'Pump!', 'cell:2', 1500)
    history = pushDraft(history, 'Pump!!', 'cell:2', 1500 + DRAFT_HISTORY_GROUP_MS)
    expect(history.past).toEqual(['', 'Pump', 'Pump!'])
  })

  it('drops the redo steps on a new edit, ignores no-op edits and caps the history', () => {
    let history = createDraftHistory(0)
    history = pushDraft(history, 1, undefined, 0)
    history = undoDraft(history)
    history = pushDraft(history, 2, undefined, 10)
    expect(history.future).toEqual([])
    expect(pushDraft(history, 2, undefined, 20)).toBe(history)
    for (let value = 3; value < DRAFT_HISTORY_LIMIT + 20; value += 1)
      history = pushDraft(history, value, undefined, value * 10_000)
    expect(history.past).toHaveLength(DRAFT_HISTORY_LIMIT)
  })

  it('never merges an edit into a step restored by undo', () => {
    let history = createDraftHistory('a')
    history = pushDraft(history, 'ab', 'cell', 1000)
    history = undoDraft(history)
    history = pushDraft(history, 'ax', 'cell', 1100)
    expect(history.past).toEqual(['a'])
    expect(undoDraft(history).present).toBe('a')
  })
})
