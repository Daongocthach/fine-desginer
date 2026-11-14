import { describe, expect, it } from 'vitest'
import { createDesignerStore } from '../stores/designer.store'
import type { AgentProposal } from '../types'
import { proposalChangeCount, proposalNeedsReview, waitUntilDocumentClean } from './agent-auto-apply.utils'

const proposal = (extra: Partial<AgentProposal> = {}) =>
  ({ operations: [{ type: 'DELETE_WIDGET', widgetId: 'w1' }], ...extra }) as unknown as AgentProposal

describe('agent auto-apply', () => {
  it('counts every kind of change', () => {
    expect(
      proposalChangeCount(
        proposal({
          tagOperations: [{ type: 'UPDATE_TAG', tagId: 't1', patch: {} }],
          screenOperations: [{ type: 'CREATE_SCREEN', screenId: 's', name: 'S' }],
        }),
      ),
    ).toBe(3)
  })

  it('reviews only proposals that delete tags', () => {
    expect(proposalNeedsReview(proposal())).toBe(false)
    expect(proposalNeedsReview(proposal({ tagOperations: [{ type: 'CREATE_TAG' } as never] }))).toBe(false)
    expect(proposalNeedsReview(proposal({ tagOperations: [{ type: 'DELETE_TAG', tagId: 't1' }] }))).toBe(true)
  })

  it('waits for pending edits to be saved', async () => {
    const store = createDesignerStore()
    await expect(waitUntilDocumentClean(store)).resolves.toBe(true)
    store.getState().actions.markDirty()
    const waiting = waitUntilDocumentClean(store, 1_000)
    const { documentRevision } = store.getState()
    store.getState().actions.markSaved(documentRevision, 2)
    await expect(waiting).resolves.toBe(true)
    store.getState().actions.markDirty()
    await expect(waitUntilDocumentClean(store, 10)).resolves.toBe(false)
  })
})
