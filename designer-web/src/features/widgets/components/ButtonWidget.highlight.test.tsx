import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { NavigationSelectionContext } from '../hooks/useNavigationSelection'
import type { DesignerWidget } from '../types'
import { ButtonWidget } from './ButtonWidget'

function button(config: Record<string, unknown> = {}, target = 's1'): DesignerWidget {
  return {
    id: 'b1',
    type: 'BUTTON',
    x: 0,
    y: 0,
    width: 120,
    height: 40,
    rotation: 0,
    zIndex: 1,
    config: { text: 'Overview', ...config },
    bindings: [],
    actions: [{ event: 'CLICK', action: 'NAVIGATE_SCREEN', target }],
  } as DesignerWidget
}

function renderIn(widget: DesignerWidget, screenId: string) {
  return render(
    <NavigationSelectionContext.Provider value={{ screenId, selected: {}, select: () => {} }}>
      <ButtonWidget widget={widget} runtime />
    </NavigationSelectionContext.Provider>,
  )
}

describe('ButtonWidget active highlight', () => {
  it('stays plain by default even on the target screen', () => {
    renderIn(button(), 's1')
    expect(screen.getByRole('button', { name: 'Overview' })).not.toHaveAttribute('aria-current')
  })

  it('lights up with the active style when highlightActive matches the shown screen', () => {
    renderIn(button({ highlightActive: true, activeBackground: '#ff0000', activeTextColor: '#00ff00' }), 's1')
    const btn = screen.getByRole('button', { name: 'Overview' })
    expect(btn).toHaveAttribute('aria-current', 'page')
    expect(btn).toHaveStyle({ background: '#ff0000', color: '#00ff00' })
  })

  it('is not active on another screen', () => {
    renderIn(button({ highlightActive: true }), 's2')
    expect(screen.getByRole('button', { name: 'Overview' })).not.toHaveAttribute('aria-current')
  })
})

describe('ButtonWidget badge', () => {
  it('renders nothing without a badge', () => {
    renderIn(button(), 's1')
    expect(screen.queryByLabelText(/cảnh báo/)).not.toBeInTheDocument()
  })

  it('shows the config badge and a bound value over it', () => {
    const { rerender } = render(<ButtonWidget widget={button({ badge: 7 })} runtime />)
    expect(screen.getByText('7')).toBeInTheDocument()
    rerender(<ButtonWidget widget={button({ badge: 7 })} values={{ badge: 120 }} runtime />)
    expect(screen.getByText('99+')).toBeInTheDocument()
  })

  it('hides a zero badge unless hideZeroBadge is off', () => {
    const { rerender } = render(<ButtonWidget widget={button({ badge: 0 })} runtime />)
    expect(screen.queryByText('0')).not.toBeInTheDocument()
    rerender(<ButtonWidget widget={button({ badge: 0, hideZeroBadge: false })} runtime />)
    expect(screen.getByText('0')).toBeInTheDocument()
  })
})
