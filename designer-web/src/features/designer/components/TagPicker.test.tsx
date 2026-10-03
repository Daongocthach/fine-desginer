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

  it('pages through large tag lists with "show more" and resets on a new search', () => {
    const many: TagOption[] = Array.from({ length: 250 }, (_, index) => ({
      id: `t${index}`,
      name: `Load_${String(index).padStart(3, '0')}`,
      dataType: 'DOUBLE',
    }))
    renderWithProviders(<TagPicker tags={many} onChange={() => {}} label="Biến (Tag)" />)
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Biến (Tag)' }), { button: 0 })
    const rows = () => screen.getAllByRole('menuitem')

    expect(rows()).toHaveLength(100)
    fireEvent.click(screen.getByRole('button', { name: 'Xem thêm 100' }))
    expect(rows()).toHaveLength(200)
    expect(screen.getByText('Load_199')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Xem thêm 50' }))
    expect(rows()).toHaveLength(250)
    expect(screen.queryByRole('button', { name: /Xem thêm/ })).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Tìm theo tên, địa chỉ, kiểu…'), { target: { value: 'Load_' } })
    expect(rows()).toHaveLength(100)
  })
})
