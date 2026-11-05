import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CanvasStatusBar } from './CanvasStatusBar'

describe('CanvasStatusBar', () => {
  it('toggles the grid and omits grid spacing and widget count', () => {
    const onGridChange = vi.fn()
    render(
      <CanvasStatusBar
        screen={{ width: 1920, height: 1080 }}
        showGrid={false}
        onGridChange={onGridChange}
        zoom={1}
        showRulers
        onRulersChange={vi.fn()}
        onFitToWindow={vi.fn()}
        onZoomChange={vi.fn()}
      />,
    )
    const toggle = screen.getByRole('switch', { name: 'Hiện lưới' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(toggle)
    expect(onGridChange).toHaveBeenCalledWith(true)
    expect(screen.getByText('1920 × 1080')).toBeInTheDocument()
    expect(screen.queryByText(/10\s*px|widget/i)).not.toBeInTheDocument()
  })
})
