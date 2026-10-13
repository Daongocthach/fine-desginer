import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DesignerSidebar } from './DesignerSidebar'

describe('DesignerSidebar', () => {
  it('calls onWidgetClick when a widget item is clicked', () => {
    const handleWidgetClick = vi.fn()
    render(<DesignerSidebar onWidgetClick={handleWidgetClick} />)

    const treeitems = screen.getAllByRole('treeitem')
    const button = treeitems.find((el) => el.tagName === 'BUTTON' && el.textContent?.includes('Khung / Thẻ'))!
    expect(button).toBeDefined()
    fireEvent.click(button)

    expect(handleWidgetClick).toHaveBeenCalledTimes(1)
    expect(handleWidgetClick).toHaveBeenCalledWith(expect.objectContaining({ type: 'PANEL' }))
  })

  it('triggers onWidgetClick on dragend if the user just clicked without dragging', () => {
    const handleWidgetClick = vi.fn()
    render(<DesignerSidebar onWidgetClick={handleWidgetClick} />)

    const treeitems = screen.getAllByRole('treeitem')
    const button = treeitems.find((el) => el.tagName === 'BUTTON' && el.textContent?.includes('Khung / Thẻ'))!

    const dataTransfer = {
      setData: vi.fn(),
      effectAllowed: 'none',
      dropEffect: 'none',
    }

    // Simulate mouse down triggering HTML5 dragstart at (100, 100)
    fireEvent.dragStart(button, {
      clientX: 100,
      clientY: 100,
      dataTransfer,
    })

    // Simulate mouse up triggering dragend without significant movement
    fireEvent.dragEnd(button, {
      clientX: 101,
      clientY: 100,
      dataTransfer: { dropEffect: 'none' },
    })

    expect(handleWidgetClick).toHaveBeenCalledTimes(1)
    expect(handleWidgetClick).toHaveBeenCalledWith(expect.objectContaining({ type: 'PANEL' }))
  })

  it('does NOT trigger onWidgetClick on dragend if the user actually dragged', () => {
    const handleWidgetClick = vi.fn()
    render(<DesignerSidebar onWidgetClick={handleWidgetClick} />)

    const treeitems = screen.getAllByRole('treeitem')
    const button = treeitems.find((el) => el.tagName === 'BUTTON' && el.textContent?.includes('Khung / Thẻ'))!

    const dataTransfer = {
      setData: vi.fn(),
      effectAllowed: 'none',
      dropEffect: 'none',
    }

    fireEvent.dragStart(button, {
      clientX: 100,
      clientY: 100,
      dataTransfer,
    })

    // Move far (> 8px)
    fireEvent.drag(button, {
      clientX: 250,
      clientY: 100,
    })

    fireEvent.dragEnd(button, {
      clientX: 250,
      clientY: 100,
      dataTransfer: { dropEffect: 'copy' },
    })

    expect(handleWidgetClick).not.toHaveBeenCalled()
  })
})
