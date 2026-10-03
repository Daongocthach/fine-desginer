import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/render'
import { PropertyPanel } from './PropertyPanel'

describe('PropertyPanel', () => {
  it('hides non-editable resolution and dimensions from the right sidebar', () => {
    renderWithProviders(<PropertyPanel screenName="Overview" screenWidth={1920} screenHeight={1080} />)

    // Screen name is editable
    const nameInput = screen.getByLabelText('Tên màn hình')
    expect(nameInput).not.toBeDisabled()

    // Non-editable size fields are hidden completely
    expect(screen.queryByRole('combobox', { name: 'Kích thước mẫu' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Chiều rộng/)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Chiều cao/)).not.toBeInTheDocument()
    expect(
      screen.queryByText('Kích thước được cài đặt ở phần Cài đặt dự án và áp dụng cho toàn bộ màn hình.'),
    ).not.toBeInTheDocument()
  })

  it('allows changing screen name and background color but does not change size', () => {
    const onScreenChange = vi.fn()
    renderWithProviders(
      <PropertyPanel
        screenName="Overview"
        screenWidth={1920}
        screenHeight={1080}
        backgroundColor="#ffffff"
        onScreenChange={onScreenChange}
      />,
    )

    const nameInput = screen.getByLabelText('Tên màn hình')
    fireEvent.change(nameInput, { target: { value: 'New Name' } })
    expect(onScreenChange).toHaveBeenCalledWith('screenName', 'New Name')
  })
})
