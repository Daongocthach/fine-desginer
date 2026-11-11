import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import { MasterScreenUnderlay } from './MasterScreenUnderlay'

const masterWidgets: { current: DesignerWidget[] } = { current: [] }

vi.mock('@/features/widgets/hooks', () => ({
  useScreenWidgets: (id?: string) => ({ data: id ? masterWidgets.current : undefined }),
}))

function navButton(id: string, text: string, config: Record<string, unknown> = {}): DesignerWidget {
  return {
    id,
    type: 'NAVIGATION_BUTTON',
    parentWidgetId: 'sidebar',
    screenId: 'master',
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

// The underlay is aria-hidden, so query buttons including hidden ones.
const isCurrent = (name: string) =>
  screen.getByRole('button', { name: new RegExp(name), hidden: true }).getAttribute('aria-current')

describe('MasterScreenUnderlay navigation highlight', () => {
  beforeEach(() => {
    masterWidgets.current = [
      navButton('a', 'Overview', { active: true, targetScreenId: 's1' }),
      navButton('b', 'Workshop', { targetScreenId: 's2' }),
    ]
  })

  it('highlights the master menu item targeting the screen being designed', () => {
    render(<MasterScreenUnderlay screenId="s2" config={{ masterScreenId: 'master' }} />)
    expect(isCurrent('Workshop')).toBe('page')
    expect(isCurrent('Overview')).toBeNull()
  })

  it('highlights nothing on a screen the menu does not target, as at runtime', () => {
    render(<MasterScreenUnderlay screenId="s9" config={{ masterScreenId: 'master' }} />)
    expect(isCurrent('Overview')).toBeNull()
    expect(isCurrent('Workshop')).toBeNull()
  })
})
