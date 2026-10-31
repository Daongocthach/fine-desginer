import { fireEvent, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { useTagValues } from '@/features/tags/hooks'
import { storage, STORAGE_KEYS } from '@/utils/storage'
import { TagWatchPanel } from './TagWatchPanel'

vi.mock('@/features/tags/hooks', () => ({ useTagValues: vi.fn() }))
vi.mock('../TagManagerDialog', () => ({
  TagManagerDialog: ({
    open,
    onOpenChange,
    onPickTag,
    attachedTagIds = [],
    description,
  }: {
    open: boolean
    onOpenChange: (open: boolean) => void
    onPickTag: (tag: { id: string; name: string; unit?: string }) => void
    attachedTagIds?: string[]
    description?: string
  }) =>
    open ? (
      <div role="dialog" aria-label="Quản lý biến">
        {description}
        <button onClick={() => onPickTag({ id: 't1', name: 'Pressure', unit: 'bar' })}>
          {attachedTagIds.includes('t1') ? 'Đổi Pressure' : 'Gắn tag Pressure'}
        </button>
        <button onClick={() => onPickTag({ id: 't2', name: 'Flow' })}>Gắn tag Flow</button>
        <button onClick={() => onOpenChange(false)}>Đóng</button>
      </div>
    ) : null,
}))
const tag = { id: 't1', name: 'Pressure', unit: 'bar' }

beforeEach(() => {
  const saved = new Map<string, string>()
  vi.spyOn(storage, 'get').mockImplementation((key) => saved.get(key) ?? null)
  vi.spyOn(storage, 'set').mockImplementation((key, value) => {
    saved.set(key, value)
  })
  vi.spyOn(storage, 'remove').mockImplementation((key) => {
    saved.delete(key)
  })
  storage.remove(STORAGE_KEYS.watchedTags('p1'))
  storage.remove(STORAGE_KEYS.watchedTags('p2'))
  vi.mocked(useTagValues).mockReturnValue({
    data: { values: { t1: { value: 0, quality: 'Good' } } },
    isError: false,
  } as never)
})

function chooseTag() {
  fireEvent.click(screen.getByRole('button', { name: 'Chọn biến theo dõi' }))
  fireEvent.click(screen.getByRole('button', { name: 'Gắn tag Pressure' }))
  fireEvent.click(screen.getByRole('button', { name: 'Đóng' }))
}

describe('sidebar tag watch', () => {
  it('collapses to a header, pauses reads and remembers the state without losing watched tags', () => {
    storage.set(STORAGE_KEYS.watchedTags('p1'), JSON.stringify([tag]))
    const { rerender } = renderWithProviders(<TagWatchPanel key="first" projectId="p1" />)
    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn theo dõi biến' }))
    expect(screen.getByRole('region', { name: 'Theo dõi biến' })).toHaveClass('h-10')
    expect(screen.getByText('0 bar')).not.toBeVisible()
    expect(useTagValues).toHaveBeenLastCalledWith('p1', expect.objectContaining({ tagIds: ['t1'], enabled: false }))
    rerender(<TagWatchPanel key="reopen" projectId="p1" />)
    expect(screen.getByRole('button', { name: 'Mở rộng theo dõi biến' })).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(screen.getByRole('button', { name: 'Mở rộng theo dõi biến' }))
    expect(screen.getByText('0 bar')).toBeVisible()
    expect(useTagValues).toHaveBeenLastCalledWith('p1', expect.objectContaining({ enabled: true }))
  })

  it('adds selected tags, reads only watched IDs, and removes them', () => {
    renderWithProviders(<TagWatchPanel projectId="p1" />)
    // An empty list keeps the panel compact; it grows once something is watched.
    expect(screen.getByRole('region', { name: 'Theo dõi biến' })).not.toHaveClass('h-56')
    chooseTag()
    expect(screen.getByRole('region', { name: 'Theo dõi biến' })).toHaveClass('h-56', 'shrink-0')
    expect(within(screen.getByRole('region', { name: 'Theo dõi biến' })).getByText('0 bar')).toBeInTheDocument()
    expect(useTagValues).toHaveBeenLastCalledWith('p1', expect.objectContaining({ mode: 'live', tagIds: ['t1'] }))
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ theo dõi Pressure' }))
    expect(useTagValues).toHaveBeenLastCalledWith('p1', expect.objectContaining({ tagIds: [] }))
  })

  it('restores a project watch list and isolates another project', () => {
    storage.set(STORAGE_KEYS.watchedTags('p1'), JSON.stringify([tag]))
    const { rerender } = renderWithProviders(<TagWatchPanel key="p1" projectId="p1" />)
    expect(screen.getByText('0 bar')).toBeInTheDocument()
    rerender(<TagWatchPanel key="p2" projectId="p2" />)
    expect(screen.queryByText('Pressure')).not.toBeInTheDocument()
    expect(useTagValues).toHaveBeenLastCalledWith('p2', expect.objectContaining({ tagIds: [] }))
  })

  it('opens the manager to replace an already watched variable', () => {
    storage.set(STORAGE_KEYS.watchedTags('p1'), JSON.stringify([tag]))
    renderWithProviders(<TagWatchPanel projectId="p1" />)
    fireEvent.click(screen.getByRole('button', { name: 'Đổi Pressure' }))
    expect(screen.getByRole('dialog', { name: 'Quản lý biến' })).toHaveTextContent('Chọn biến để thay cho Pressure.')
    fireEvent.click(screen.getByRole('button', { name: 'Gắn tag Flow' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(useTagValues).toHaveBeenLastCalledWith('p1', expect.objectContaining({ tagIds: ['t2'] }))
  })

  it('shows live numbers with at most 2 decimals', () => {
    storage.set(STORAGE_KEYS.watchedTags('p1'), JSON.stringify([tag, { id: 't2', name: 'Flow' }]))
    vi.mocked(useTagValues).mockReturnValue({
      data: { values: { t1: { value: 23.456789, quality: 'Good' }, t2: { value: 12.5, quality: 'Good' } } },
      isError: false,
    } as never)
    renderWithProviders(<TagWatchPanel projectId="p1" />)
    expect(screen.getByText('23.46 bar')).toBeInTheDocument()
    expect(screen.getByText('12.5')).toBeInTheDocument()
    expect(screen.queryByText(/23\.456/)).not.toBeInTheDocument()
  })

  it('shows missing or bad data without using a made-up value', () => {
    storage.set(STORAGE_KEYS.watchedTags('p1'), JSON.stringify([tag]))
    vi.mocked(useTagValues).mockReturnValue({ data: { values: { t1: { value: 99, quality: 'Bad' } } } } as never)
    renderWithProviders(<TagWatchPanel projectId="p1" />)
    expect(screen.getByText('—')).toBeInTheDocument()
    expect(screen.queryByText('99 bar')).not.toBeInTheDocument()
  })
})
