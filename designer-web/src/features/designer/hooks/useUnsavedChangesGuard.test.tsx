import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryRouter, Link, RouterProvider } from 'react-router-dom'
import { ConfirmDialogHost } from '@/common/components/feedback'
import { useModelUploadStore } from '@/features/widgets/stores/model-upload.store'
import { selectHasUnsavedChanges } from '../stores/designer.selectors'
import { DesignerProvider, useDesignerActions, useDesignerStore, useDesignerStoreApi } from '../stores/designer.store'
import { useUnsavedChangesGuard } from './useUnsavedChangesGuard'

/** Editor stub: "edit" makes the document dirty; `flush` either saves or fails. */
function Editor({ saveSucceeds }: { saveSucceeds: boolean }) {
  const store = useDesignerStoreApi()
  const actions = useDesignerActions()
  const hasUnsavedChanges = useDesignerStore(selectHasUnsavedChanges)
  useUnsavedChangesGuard(hasUnsavedChanges, () => {
    const revision = store.getState().documentRevision
    actions.markSaving(revision)
    setTimeout(() => {
      if (saveSucceeds) actions.markSaved(revision, 2)
      else actions.markSaveError(revision, 'offline')
    }, 10)
  })
  return (
    <>
      <button type="button" onClick={actions.markDirty}>
        edit
      </button>
      <Link to="/other">leave</Link>
      <Link to="/editor?tab=data">same page</Link>
    </>
  )
}

function renderEditor(saveSucceeds: boolean) {
  const router = createMemoryRouter(
    [
      {
        path: '/editor',
        element: (
          <DesignerProvider>
            <Editor saveSucceeds={saveSucceeds} />
          </DesignerProvider>
        ),
      },
      { path: '/other', element: <p>other page</p> },
    ],
    { initialEntries: ['/editor'] },
  )
  render(
    <>
      <RouterProvider router={router} />
      <ConfirmDialogHost />
    </>,
  )
  return router
}

describe('useUnsavedChangesGuard', () => {
  const nativeConfirm = vi.spyOn(window, 'confirm')

  afterEach(() => {
    nativeConfirm.mockClear()
    useModelUploadStore.setState({ activeUploads: 0 })
  })

  it('saves pending edits, then leaves without asking', async () => {
    const router = renderEditor(true)
    await userEvent.click(screen.getByRole('button', { name: 'edit' }))
    await userEvent.click(screen.getByRole('link', { name: 'leave' }))
    expect(await screen.findByText('other page')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/other')
    expect(nativeConfirm).not.toHaveBeenCalled()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('asks with the app dialog when saving fails, and stays on "Stay"', async () => {
    const router = renderEditor(false)
    await userEvent.click(screen.getByRole('button', { name: 'edit' }))
    await userEvent.click(screen.getByRole('link', { name: 'leave' }))
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument()
    expect(nativeConfirm).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Ở lại' }))
    await act(async () => {})
    expect(router.state.location.pathname).toBe('/editor')
  })

  it('leaves when the user confirms in the app dialog', async () => {
    const router = renderEditor(false)
    await userEvent.click(screen.getByRole('button', { name: 'edit' }))
    await userEvent.click(screen.getByRole('link', { name: 'leave' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Vẫn rời trang' }))
    expect(await screen.findByText('other page')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/other')
  })

  it('does not block query-string changes on the same page', async () => {
    const router = renderEditor(false)
    await userEvent.click(screen.getByRole('button', { name: 'edit' }))
    await userEvent.click(screen.getByRole('link', { name: 'same page' }))
    expect(router.state.location.search).toBe('?tab=data')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('asks before leaving while a 3D model is uploading, and stays on "Stay"', async () => {
    const router = renderEditor(true)
    act(() => useModelUploadStore.getState().begin())
    await userEvent.click(screen.getByRole('link', { name: 'leave' }))
    expect(await screen.findByText('Đang tải lên mô hình 3D')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ở lại' }))
    await act(async () => {})
    expect(router.state.location.pathname).toBe('/editor')

    await userEvent.click(screen.getByRole('link', { name: 'leave' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Vẫn rời trang' }))
    expect(await screen.findByText('other page')).toBeInTheDocument()
  })

  it('warns the browser before unloading while a 3D model is uploading', () => {
    renderEditor(true)
    const idle = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(idle)
    expect(idle.defaultPrevented).toBe(false)
    act(() => useModelUploadStore.getState().begin())
    const uploading = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(uploading)
    expect(uploading.defaultPrevented).toBe(true)
  })
})
