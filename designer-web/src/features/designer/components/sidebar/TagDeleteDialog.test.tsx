import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useEffect } from 'react'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '@/test/render'
import { deleteTag } from '@/features/tags/services/tag.service'
import { toast } from '@/common/components/ui/sonner'
import type { DesignerWidget } from '@/features/widgets/types'
import { getTagUsages } from '../../services/tag-usages.service'
import { DesignerProvider, useDesignerStoreApi, type DesignerStoreApi } from '../../stores/designer.store'
import { DesignerSaveFlushContext } from '../../designer-save.context'
import { TagDeleteDialog } from './TagDeleteDialog'

vi.mock('@/common/components/ui/sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))
vi.mock('../../services/tag-usages.service', () => ({ getTagUsages: vi.fn() }))
vi.mock('@/features/tags/services/tag.service', () => ({ deleteTag: vi.fn() }))

const mockScreen = { id: 's1', projectId: 'p1', name: 'Main', width: 800, height: 600, designVersion: 1 }
const boundWidget: DesignerWidget = {
  id: 'w1',
  type: 'TEXT',
  name: 'Label',
  x: 10,
  y: 10,
  width: 100,
  height: 40,
  rotation: 0,
  zIndex: 0,
  config: {},
  bindings: [{ property: 'text', tagId: 'tag-1' }],
}

let storeRef: { current: DesignerStoreApi | null } = { current: null }

function TestHarness({
  flush,
  tag = { id: 'tag-1', name: 'Speed' },
  onClose = vi.fn(),
  widgets = [boundWidget],
}: {
  flush?: (() => void) | null
  tag?: { id: string; name: string } | null
  onClose?: () => void
  widgets?: DesignerWidget[]
}) {
  return (
    <DesignerProvider initial={{ screen: mockScreen, widgets }}>
      <TestHarnessInner flush={flush} tag={tag} onClose={onClose} />
    </DesignerProvider>
  )
}

function TestHarnessInner({
  flush,
  tag,
  onClose,
}: {
  flush?: (() => void) | null
  tag: { id: string; name: string } | null
  onClose: () => void
}) {
  const store = useDesignerStoreApi()
  useEffect(() => {
    storeRef.current = store
  }, [store])

  return (
    <DesignerSaveFlushContext.Provider value={flush ?? null}>
      <TagDeleteDialog projectId="p1" tag={tag} onClose={onClose} onShowUsages={vi.fn()} />
    </DesignerSaveFlushContext.Provider>
  )
}

describe('TagDeleteDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getTagUsages).mockResolvedValue({ usages: [], broken: [], unusedTagIds: [] })
    vi.mocked(deleteTag).mockResolvedValue({
      id: 'tag-1',
      datasourceId: 'ds-1',
      externalId: 'ext-1',
      name: 'Speed',
      address: 'ns=2;s=Speed',
      dataType: 'FLOAT',
      cleanup: { bindings: 1, screenIds: ['s1'] },
    })
    storeRef = { current: null }
  })

  it('keeps delete button enabled on dirty screen, then flushes and deletes on click', async () => {
    const onClose = vi.fn()
    const flush = vi.fn(() => {
      const store = storeRef.current
      if (store) {
        store.getState().actions.markSaved(store.getState().documentRevision, 2)
      }
    })

    renderWithProviders(<TestHarness flush={flush} onClose={onClose} />)

    // Mark the document dirty
    act(() => {
      storeRef.current?.getState().actions.markDirty()
    })

    const deleteButton = screen.getByRole('button', { name: 'Xóa biến' })
    expect(deleteButton).toBeEnabled()

    fireEvent.click(deleteButton)

    expect(flush).toHaveBeenCalledTimes(1)
    await waitFor(() => {
      expect(deleteTag).toHaveBeenCalledWith('tag-1')
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('disables delete button and shows conflict message when saveConflict is true', async () => {
    renderWithProviders(<TestHarness flush={null} />)

    act(() => {
      storeRef.current?.getState().actions.markSaveConflict('Outdated')
    })

    const deleteButton = screen.getByRole('button', { name: 'Xóa biến' })
    expect(deleteButton).toBeDisabled()

    expect(
      screen.getByText('Màn hình đang mở đã thay đổi ở nơi khác: hãy tải phiên bản mới nhất rồi xóa.'),
    ).toBeInTheDocument()
  })

  it('disables delete button and shows locked message when documentLocked is true', async () => {
    renderWithProviders(<TestHarness flush={null} />)

    act(() => {
      storeRef.current?.getState().actions.setDocumentLocked(true)
    })

    const deleteButton = screen.getByRole('button', { name: 'Xóa biến' })
    expect(deleteButton).toBeDisabled()

    expect(
      screen.getByText('Trợ lý AI đang áp dụng thay đổi cho màn hình đang mở: vui lòng đợi hoàn tất.'),
    ).toBeInTheDocument()
  })

  it('toasts error and aborts delete if saving the open screen fails', async () => {
    const onClose = vi.fn()
    const flush = vi.fn(() => {
      // Simulate save conflict during save flush
      storeRef.current?.getState().actions.markSaveConflict('Conflict during save')
    })

    renderWithProviders(<TestHarness flush={flush} onClose={onClose} />)

    act(() => {
      storeRef.current?.getState().actions.markDirty()
    })

    const deleteButton = screen.getByRole('button', { name: 'Xóa biến' })
    fireEvent.click(deleteButton)

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Không thể lưu màn hình đang mở nên biến chưa được xóa.')
    })
    expect(deleteTag).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })
})
