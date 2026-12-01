import type { DesignerStoreApi } from '../stores/designer.store'
import type { AgentProposal } from '../types'
import { isDesignerDocumentClean } from './design-sync.utils'

/** How long an AI proposal waits for pending canvas edits to be saved before it is applied. */
export const AUTO_APPLY_SAVE_WAIT_MS = 15_000

/** Number of changes a proposal makes (widgets of every screen, tags, screens and glossary). */
export function proposalChangeCount(proposal: AgentProposal): number {
  return (
    proposal.operations.length +
    (proposal.tagOperations?.length ?? 0) +
    (proposal.screenOperations?.length ?? 0) +
    (proposal.glossaryOperations?.length ?? 0) +
    (proposal.screenDesigns ?? []).reduce((total, design) => total + design.operations.length, 0)
  )
}

/** Tag deletions cannot be undone on the canvas, so such proposals are reviewed first. */
export function proposalNeedsReview(proposal: AgentProposal): boolean {
  return (proposal.tagOperations ?? []).some((operation) => operation.type === 'DELETE_TAG')
}

/**
 * Resolves true once the canvas has no unsaved edits and no save or AI apply
 * in flight (autosave stores pending edits first), false after `timeoutMs`.
 */
export function waitUntilDocumentClean(store: DesignerStoreApi, timeoutMs = AUTO_APPLY_SAVE_WAIT_MS) {
  if (isDesignerDocumentClean(store.getState())) return Promise.resolve(true)
  return new Promise<boolean>((resolve) => {
    const done = (clean: boolean) => {
      clearTimeout(timer)
      unsubscribe()
      resolve(clean)
    }
    const timer = setTimeout(() => done(false), timeoutMs)
    const unsubscribe = store.subscribe((state) => {
      if (isDesignerDocumentClean(state)) done(true)
    })
  })
}
