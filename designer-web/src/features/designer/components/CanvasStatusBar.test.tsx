import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DesignerProvider } from '../stores/designer.store'
import { CanvasStatusBar } from './CanvasStatusBar'

describe('CanvasStatusBar', () => {
  it('toggles the grid and omits grid spacing and widget count', () => {
    const onGridChange = vi.fn()
    render(
      <DesignerProvider initial={{}}>
        <CanvasStatusBar showGrid={false} onGridChange={onGridChange} showRulers onRulersChange={vi.fn()} />
      </DesignerProvider>,
    )
    const toggle = screen.getByRole('switch', { name: 'Hiện lưới' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(toggle)
    expect(onGridChange).toHaveBeenCalledWith(true)
    expect(screen.queryByText(/10\s*px|widget/i)).not.toBeInTheDocument()
  })

  it('renders screen dimensions on the left and zoom percentage on the right', () => {
    render(
      <DesignerProvider
        initial={{
          screen: { id: 's1', name: 'Main', width: 1920, height: 1080 },
        }}
      >
        <CanvasStatusBar showGrid onGridChange={vi.fn()} showRulers onRulersChange={vi.fn()} />
      </DesignerProvider>,
    )
    expect(screen.getByText('1920 × 1080')).toBeInTheDocument()
    expect(screen.getByText('100%')).toBeInTheDocument()
  })

  it('steps the zoom with the minus and plus buttons', () => {
    render(
      <DesignerProvider initial={{ screen: { id: 's1', name: 'Main', width: 1920, height: 1080 } }}>
        <CanvasStatusBar showGrid onGridChange={vi.fn()} showRulers onRulersChange={vi.fn()} />
      </DesignerProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Phóng to' }))
    expect(screen.getByRole('button', { name: 'Tỷ lệ thu phóng canvas' })).not.toHaveTextContent('100%')
    fireEvent.click(screen.getByRole('button', { name: 'Thu nhỏ' }))
    expect(screen.getByRole('button', { name: 'Tỷ lệ thu phóng canvas' })).toHaveTextContent('100%')
  })
})
