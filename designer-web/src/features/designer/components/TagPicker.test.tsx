import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/render'
import { TagPicker } from './TagPicker'
import type { TagOption } from '../utils/tag-picker.utils'

// The popup itself is covered by its own tests; here it only needs to open and pick a tag.
vi.mock('./TagManagerDialog', () => ({
  TagManagerDialog: ({ open, onPickTag }: { open: boolean; onPickTag: (tag: { id: string; name: string }) => void }) =>
    open ? (
      <button type="button" onClick={() => onPickTag({ id: 'tag-2', name: 'Motor_Running' })}>
        pick-tag
      </button>
    ) : null,
}))

const mockTags: TagOption[] = [
  { id: 'tag-1', name: 'Motor_Speed', dataType: 'FLOAT', address: 'ns=2;s=Speed' },
  { id: 'tag-2', name: 'Motor_Running', dataType: 'BOOLEAN', address: 'ns=2;s=Running' },
]

describe('TagPicker', () => {
  it('shows the attach action when no tag is selected', () => {
    renderWithProviders(<TagPicker projectId="p1" tags={mockTags} onChange={() => {}} label="Biến (Tag)" />)
    expect(screen.getByRole('button', { name: 'Biến (Tag)' })).toHaveTextContent('Gắn tag')
  })

  it('shows the selected tag name', () => {
    renderWithProviders(
      <TagPicker projectId="p1" tags={mockTags} value="tag-1" onChange={() => {}} label="Biến (Tag)" />,
    )
    expect(screen.getByRole('button', { name: 'Biến (Tag)' })).toHaveTextContent('Motor_Speed')
    expect(screen.getByRole('button', { name: 'Biến (Tag)' })).toHaveTextContent('Đổi')
  })

  it('marks a value that is not a tag of the project as a deleted tag', () => {
    renderWithProviders(
      <TagPicker projectId="p1" tags={mockTags} value="tag-gone" onChange={() => {}} label="Biến (Tag)" />,
    )
    const field = screen.getByRole('button', { name: 'Biến (Tag)' })
    expect(field).toHaveTextContent('Biến đã bị xóa')
    expect(field).toHaveAttribute('aria-invalid', 'true')
  })

  it('does not mark a value outside a filtered list as deleted', () => {
    renderWithProviders(
      <TagPicker
        projectId="p1"
        tags={mockTags}
        value="tag-read-only"
        flagMissing={false}
        onChange={() => {}}
        label="Biến (Tag)"
      />,
    )
    expect(screen.getByRole('button', { name: 'Biến (Tag)' })).not.toHaveAttribute('aria-invalid')
  })

  it('calls onClear when unbind button is clicked', () => {
    const onClear = vi.fn()
    renderWithProviders(
      <TagPicker
        projectId="p1"
        tags={mockTags}
        value="tag-1"
        onChange={() => {}}
        onClear={onClear}
        label="Biến (Tag)"
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Hủy liên kết biến/i }))
    expect(onClear).toHaveBeenCalledTimes(1)
  })

  it('opens the tag manager popup and reports the picked tag', () => {
    const onChange = vi.fn()
    renderWithProviders(<TagPicker projectId="p1" tags={mockTags} onChange={onChange} label="Biến (Tag)" />)
    expect(screen.queryByText('pick-tag')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Biến (Tag)' }))
    fireEvent.click(screen.getByText('pick-tag'))

    expect(onChange).toHaveBeenCalledWith('tag-2')
    expect(screen.queryByText('pick-tag')).not.toBeInTheDocument()
  })

  it('stays disabled without a project to load tags from', () => {
    renderWithProviders(<TagPicker tags={mockTags} onChange={() => {}} label="Biến (Tag)" />)
    expect(screen.getByRole('button', { name: 'Biến (Tag)' })).toBeDisabled()
  })
})
