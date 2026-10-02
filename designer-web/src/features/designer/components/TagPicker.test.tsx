import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/render'
import { TagPicker } from './TagPicker'
import type { TagOption } from '../utils/tag-picker.utils'

const mockTags: TagOption[] = [
  { id: 'tag-1', name: 'Motor_Speed', dataType: 'FLOAT', address: 'ns=2;s=Speed' },
  { id: 'tag-2', name: 'Motor_Running', dataType: 'BOOLEAN', address: 'ns=2;s=Running' },
  { id: 'tag-3', name: 'Error_Message', dataType: 'STRING', address: 'ns=2;s=ErrMsg' },
]

describe('TagPicker', () => {
  it('renders placeholder when no tag is selected', () => {
    renderWithProviders(<TagPicker tags={mockTags} onChange={() => {}} label="Biến (Tag)" />)
    expect(screen.getByText(/<Chưa gắn biến\.\.\.>/i)).toBeInTheDocument()
  })

  it('renders selected tag name and data type badge', () => {
    renderWithProviders(<TagPicker tags={mockTags} value="tag-1" onChange={() => {}} label="Biến (Tag)" />)
    expect(screen.getByText('Motor_Speed')).toBeInTheDocument()
    expect(screen.getByText('FLOAT')).toBeInTheDocument()
  })

  it('calls onClear when unbind button is clicked', () => {
    const onClear = vi.fn()
    renderWithProviders(
      <TagPicker tags={mockTags} value="tag-1" onChange={() => {}} onClear={onClear} label="Biến (Tag)" />,
    )
    const unbindBtn = screen.getByRole('button', { name: /Hủy liên kết biến/i })
    fireEvent.click(unbindBtn)
    expect(onClear).toHaveBeenCalledTimes(1)
  })

  it('opens WebIQ browser and allows selecting a tag', () => {
    const onChange = vi.fn()
    renderWithProviders(<TagPicker tags={mockTags} onChange={onChange} label="Biến (Tag)" />)
    const trigger = screen.getByRole('button', { name: 'Biến (Tag)' })
    fireEvent.pointerDown(trigger, { button: 0 })

    expect(screen.getByText(/Chọn biến \(Select Item\)/i)).toBeInTheDocument()
    expect(screen.getByText('Motor_Speed')).toBeInTheDocument()

    fireEvent.click(screen.getByText('Motor_Speed'))
    expect(onChange).toHaveBeenCalledWith('tag-1')
  })

  it('filters items by category pill', () => {
    renderWithProviders(<TagPicker tags={mockTags} onChange={() => {}} label="Biến (Tag)" />)
    const trigger = screen.getByRole('button', { name: 'Biến (Tag)' })
    fireEvent.pointerDown(trigger, { button: 0 })

    // Click Boolean category pill
    const booleanPill = screen.getByRole('button', { name: 'Boolean' })
    fireEvent.click(booleanPill)

    expect(screen.getByText('Motor_Running')).toBeInTheDocument()
    expect(screen.queryByText('Motor_Speed')).not.toBeInTheDocument()
  })
})
