import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDesignerStore } from '../stores/designer.store'
import { waitForSavedDocument } from './wait-for-saved-document'

const screen = { id: 's1', projectId: 'p1', name: 'Main', width: 800, height: 600, designVersion: 1 }

describe('waitForSavedDocument', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('resolves saved immediately when document is already clean', async () => {
    const store = createDesignerStore({ screen, widgets: [] })
    const flush = vi.fn()
    const result = await waitForSavedDocument(store, flush)
    expect(result).toBe('saved')
    expect(flush).not.toHaveBeenCalled()
  })

  it('resolves conflict immediately when saveConflict is set', async () => {
    const store = createDesignerStore({ screen, widgets: [] })
    store.getState().actions.markSaveConflict('Conflict error')
    const flush = vi.fn()
    const result = await waitForSavedDocument(store, flush)
    expect(result).toBe('conflict')
    expect(flush).not.toHaveBeenCalled()
  })

  it('resolves locked immediately when documentLocked is true', async () => {
    const store = createDesignerStore({ screen, widgets: [] })
    store.getState().actions.setDocumentLocked(true)
    const flush = vi.fn()
    const result = await waitForSavedDocument(store, flush)
    expect(result).toBe('locked')
    expect(flush).not.toHaveBeenCalled()
  })

  it('calls flush and resolves saved once the store marks saved', async () => {
    const store = createDesignerStore({ screen, widgets: [] })
    store.getState().actions.markDirty()
    const flush = vi.fn(() => {
      store.getState().actions.markSaving(store.getState().documentRevision)
      store.getState().actions.markSaved(store.getState().documentRevision, 2)
    })

    const promise = waitForSavedDocument(store, flush)
    expect(flush).toHaveBeenCalledTimes(1)
    const result = await promise
    expect(result).toBe('saved')
  })

  it('resolves conflict when a conflict arises while waiting', async () => {
    const store = createDesignerStore({ screen, widgets: [] })
    store.getState().actions.markDirty()

    const promise = waitForSavedDocument(store, null)
    store.getState().actions.markSaveConflict('Outdated')
    const result = await promise
    expect(result).toBe('conflict')
  })

  it('resolves timeout after timeoutMs if document does not save', async () => {
    const store = createDesignerStore({ screen, widgets: [] })
    store.getState().actions.markDirty()

    const promise = waitForSavedDocument(store, null, 5000)
    await vi.advanceTimersByTimeAsync(5000)
    const result = await promise
    expect(result).toBe('timeout')
  })
})
