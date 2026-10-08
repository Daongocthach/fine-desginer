import { describe, expect, it } from 'vitest'
import type { DesignerSaveState } from '../stores/designer.reducer'
import { isDesignerDocumentClean, shouldLoadRemoteDesign } from './design-sync.utils'

const state = (
  overrides: Partial<{ saveState: DesignerSaveState; documentLocked: boolean; saveConflict: boolean }>,
) => ({
  saveState: 'saved' as DesignerSaveState,
  documentLocked: false,
  saveConflict: false,
  serverVersion: 3,
  ...overrides,
})

describe('design sync', () => {
  it('treats only an idle, saved and unlocked document as clean', () => {
    expect(isDesignerDocumentClean(state({ saveState: 'idle' }))).toBe(true)
    expect(isDesignerDocumentClean(state({ saveState: 'saved' }))).toBe(true)
    for (const saveState of ['dirty', 'saving', 'error'] as const)
      expect(isDesignerDocumentClean(state({ saveState }))).toBe(false)
    expect(isDesignerDocumentClean(state({ documentLocked: true }))).toBe(false)
    expect(isDesignerDocumentClean(state({ saveConflict: true }))).toBe(false)
  })

  it('loads a newer stored design only when nothing local would be lost', () => {
    expect(shouldLoadRemoteDesign(4, state({}))).toBe(true)
    expect(shouldLoadRemoteDesign(3, state({}))).toBe(false)
    expect(shouldLoadRemoteDesign(2, state({}))).toBe(false)
    expect(shouldLoadRemoteDesign(undefined, state({}))).toBe(false)
    // Pending edits are kept; their save is rejected as a conflict instead.
    expect(shouldLoadRemoteDesign(4, state({ saveState: 'dirty' }))).toBe(false)
    expect(shouldLoadRemoteDesign(4, state({ saveState: 'saving' }))).toBe(false)
  })
})
