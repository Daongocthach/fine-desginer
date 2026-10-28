import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/test/render'
import { DesignerBottomSheet } from './DesignerBottomSheet'
import { DesignerMobileTabBar } from './DesignerMobileTabBar'

describe('DesignerMobileTabBar', () => {
  it('marks the active tab and reports taps', async () => {
    const onSelect = vi.fn()
    renderWithProviders(
      <DesignerMobileTabBar active="layers" hasSelection={false} onSelect={onSelect} onSelectMore={vi.fn()} />,
    )

    expect(screen.getByRole('button', { name: 'Lớp' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Thuộc tính' })).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(screen.getByRole('button', { name: 'Thêm' }))
    expect(onSelect).toHaveBeenCalledWith('insert')
  })

  it('flags the properties tab while a widget is selected', () => {
    renderWithProviders(<DesignerMobileTabBar active={null} hasSelection onSelect={vi.fn()} onSelectMore={vi.fn()} />)

    expect(screen.getByRole('button', { name: /Thuộc tính/ })).toHaveTextContent('Đang chọn widget')
  })

  it('lists the other project destinations under More', async () => {
    const onSelectMore = vi.fn()
    renderWithProviders(
      <DesignerMobileTabBar active={null} hasSelection={false} onSelect={vi.fn()} onSelectMore={onSelectMore} />,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Khác' }))
    const items = screen.getAllByRole('menuitem')
    // Screens, widgets and templates have tabs of their own.
    expect(items).toHaveLength(8)
    await userEvent.click(items[0])
    expect(onSelectMore).toHaveBeenCalledWith('communication')
  })
})

describe('DesignerBottomSheet', () => {
  beforeAll(() => {
    // jsdom has no pointer capture.
    Element.prototype.setPointerCapture = vi.fn()
  })

  const renderSheet = (props: Partial<Parameters<typeof DesignerBottomSheet>[0]> = {}) => {
    const handlers = { onExpandedChange: vi.fn(), onClose: vi.fn() }
    renderWithProviders(
      <DesignerBottomSheet open expanded={false} label="Panel" {...handlers} {...props}>
        <p>content</p>
      </DesignerBottomSheet>,
    )
    return handlers
  }

  it('stays mounted but hidden while closed', () => {
    renderSheet({ open: false })
    expect(screen.getByText('content').closest('section')).toHaveClass('hidden')
  })

  it('toggles its height when the handle is tapped', async () => {
    const { onExpandedChange } = renderSheet()
    await userEvent.click(screen.getByRole('button', { name: 'Mở rộng bảng' }))
    expect(onExpandedChange).toHaveBeenCalledWith(true)
  })

  it('closes on a downward swipe from half height', () => {
    const { onClose, onExpandedChange } = renderSheet()
    const handle = screen.getByRole('button', { name: 'Mở rộng bảng' })
    fireEvent.pointerDown(handle, { pointerId: 1, clientY: 100 })
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 180 })
    fireEvent.pointerUp(handle, { pointerId: 1, clientY: 180 })
    fireEvent.click(handle)

    expect(onClose).toHaveBeenCalled()
    // The click that ends a drag does not also toggle the height.
    expect(onExpandedChange).not.toHaveBeenCalled()
  })
})
