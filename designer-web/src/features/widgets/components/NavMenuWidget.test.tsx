import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { NavigationSelectionContext } from '../hooks/useNavigationSelection'
import type { DesignerWidget } from '../types'
import { NavMenuWidget } from './NavMenuWidget'

const items = [
  { id: 'plant', label: 'Plant', icon: 'layout-dashboard', targetScreenId: 's-plant' },
  {
    id: 'w9',
    label: 'Workshop 9',
    targetScreenId: 's-w9',
    expand: 'always',
    children: [
      {
        id: 'alu',
        label: 'Aluminium',
        targetScreenId: 's-alu',
        children: [{ id: 'ac1', label: 'AC Set 1', targetScreenId: 's-ac1' }],
      },
      { id: 'sand', label: 'Sandcore', targetScreenId: 's-sand' },
    ],
  },
  { id: 'sec', label: 'Security', targetScreenId: 's-sec', dividerBefore: true },
]

function menu(config: Record<string, unknown> = {}): DesignerWidget {
  return {
    id: 'menu',
    type: 'NAV_MENU',
    name: 'Main menu',
    x: 0,
    y: 0,
    width: 220,
    height: 600,
    rotation: 0,
    zIndex: 1,
    config: { items, ...config },
    bindings: [],
  } as DesignerWidget
}

function renderOn(screenId: string | undefined, props: { onNavigate?: (id: string) => void; runtime?: boolean } = {}) {
  return render(
    <NavigationSelectionContext.Provider value={{ screenId, selected: {}, select: () => {} }}>
      <NavMenuWidget widget={menu()} runtime={props.runtime ?? true} onNavigate={props.onNavigate} />
    </NavigationSelectionContext.Provider>,
  )
}

const item = (name: string) => screen.getByRole('button', { name })

describe('NavMenuWidget', () => {
  it('highlights the item of the shown screen and its parents, and opens their branches', () => {
    renderOn('s-ac1')
    expect(item('AC Set 1').getAttribute('aria-current')).toBe('page')
    expect(item('AC Set 1').dataset.state).toBe('current')
    expect(item('Aluminium').dataset.state).toBe('parent')
    expect(item('Workshop 9').dataset.state).toBe('parent')
    expect(item('Plant').dataset.state).toBe('none')
    expect(item('Aluminium').getAttribute('aria-expanded')).toBe('true')
  })

  it('keeps auto branches closed away from their screens', () => {
    renderOn('s-plant')
    expect(screen.queryByRole('button', { name: 'AC Set 1' })).toBeNull()
    expect(item('Sandcore')).toBeTruthy()
    expect(item('Plant').getAttribute('aria-current')).toBe('page')
  })

  it('opens the target screen on click at runtime', () => {
    const onNavigate = vi.fn()
    renderOn('s-plant', { onNavigate })
    fireEvent.click(item('Security'))
    expect(onNavigate).toHaveBeenCalledWith('s-sec')
    fireEvent.click(item('Plant'))
    expect(onNavigate).toHaveBeenCalledTimes(1)
  })

  it('does not navigate in the designer and uses the preview screen without a shown screen', () => {
    const onNavigate = vi.fn()
    render(<NavMenuWidget widget={menu({ previewScreenId: 's-sand' })} onNavigate={onNavigate} />)
    expect(item('Sandcore').getAttribute('aria-current')).toBe('page')
    fireEvent.click(item('Plant'))
    expect(onNavigate).not.toHaveBeenCalled()
  })

  it('draws a divider above flagged items', () => {
    renderOn('s-plant')
    expect(screen.getAllByRole('separator')).toHaveLength(1)
  })

  it('draws section children as a block below the top item, with markers, tags and disabled rows', () => {
    const sectioned = [
      {
        id: 'w9',
        label: 'Workshop 9',
        targetScreenId: 's-w9',
        expand: 'always',
        children: [
          {
            id: 'alu',
            label: 'Aluminium',
            targetScreenId: 's-alu',
            childrenDisplay: 'section',
            children: [
              { id: 'set1', label: 'Set 1', marker: '1', targetScreenId: 's-set1', dividerBefore: true },
              { id: 'alarm', label: 'Alarm', icon: 'triangle-alert', tag: 'SOON', disabled: true, dividerBefore: true },
            ],
          },
          { id: 'sand', label: 'Sandcore', targetScreenId: 's-sand' },
        ],
      },
      { id: 'sec', label: 'Security', targetScreenId: 's-sec', dividerBefore: true },
    ]
    const onNavigate = vi.fn()
    const widget = { ...menu(), config: { items: sectioned } } as DesignerWidget
    const { rerender } = render(
      <NavigationSelectionContext.Provider value={{ screenId: 's-set1', selected: {}, select: () => {} }}>
        <NavMenuWidget widget={widget} runtime onNavigate={onNavigate} />
      </NavigationSelectionContext.Provider>,
    )
    const names = screen.getAllByRole('button').map((button) => button.textContent)
    expect(names).toEqual(['Workshop 9', 'Aluminium', 'Sandcore', '1Set 1', 'AlarmSOON', 'Security'])
    expect(item('Set 1').getAttribute('aria-current')).toBe('page')
    expect(item('Aluminium').dataset.state).toBe('parent')
    expect(item('Workshop 9').dataset.state).toBe('parent')
    fireEvent.click(screen.getByRole('button', { name: /^Alarm/ }))
    expect(onNavigate).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /^Alarm/ }).getAttribute('aria-disabled')).toBe('true')
    rerender(
      <NavigationSelectionContext.Provider value={{ screenId: 's-sand', selected: {}, select: () => {} }}>
        <NavMenuWidget widget={widget} runtime onNavigate={onNavigate} />
      </NavigationSelectionContext.Provider>,
    )
    expect(screen.queryByRole('button', { name: /Set 1/ })).toBeNull()
  })
})
