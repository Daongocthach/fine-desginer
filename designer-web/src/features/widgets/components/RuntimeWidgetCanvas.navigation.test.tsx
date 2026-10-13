import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { DesignerWidget } from '../types'
import { RuntimeWidgetCanvas } from './RuntimeWidgetCanvas'

function navButton(id: string, text: string, config: Record<string, unknown> = {}): DesignerWidget {
  return {
    id,
    type: 'NAVIGATION_BUTTON',
    parentWidgetId: 'sidebar',
    x: 0,
    y: 0,
    width: 160,
    height: 48,
    rotation: 0,
    zIndex: 1,
    config: { text, ...config },
    bindings: [],
  } as DesignerWidget
}

const isCurrent = (name: string) => screen.getByRole('button', { name: new RegExp(name) }).getAttribute('aria-current')

describe('RuntimeWidgetCanvas navigation buttons', () => {
  it('moves the active item to the clicked button even without a target screen', () => {
    const widgets = [navButton('a', 'Overview', { active: true }), navButton('b', 'Trends')]
    render(<RuntimeWidgetCanvas widgets={widgets} width={400} height={300} popupStack={[]} onClosePopup={() => {}} />)
    expect(isCurrent('Overview')).toBe('page')
    fireEvent.click(screen.getByRole('button', { name: /Trends/ }))
    expect(isCurrent('Trends')).toBe('page')
    expect(isCurrent('Overview')).toBeNull()
  })

  it('marks the button targeting the shown screen as active and still navigates', () => {
    const onNavigate = vi.fn()
    const widgets = [
      navButton('a', 'Overview', { active: true, targetScreenId: 's1' }),
      navButton('b', 'Trends', { targetScreenId: 's2' }),
    ]
    const { rerender } = render(
      <RuntimeWidgetCanvas
        widgets={widgets}
        screenId="s2"
        width={400}
        height={300}
        popupStack={[]}
        onNavigate={onNavigate}
        onClosePopup={() => {}}
      />,
    )
    expect(isCurrent('Trends')).toBe('page')
    fireEvent.click(screen.getByRole('button', { name: /Overview/ }))
    expect(onNavigate).toHaveBeenCalledWith('s1')
    rerender(
      <RuntimeWidgetCanvas
        widgets={widgets}
        screenId="s1"
        width={400}
        height={300}
        popupStack={[]}
        onNavigate={onNavigate}
        onClosePopup={() => {}}
      />,
    )
    expect(isCurrent('Overview')).toBe('page')
    expect(isCurrent('Trends')).toBeNull()
  })
})
