import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { AlarmPriorityBadge } from './AlarmPriorityBadge'
import { PRIORITY_COLORS } from '../constants/alarm-colors.constants'

describe('AlarmPriorityBadge', () => {
  it('renders priority 1 with color styling and translated label', () => {
    const { container } = render(<AlarmPriorityBadge priority={1} />)
    const badge = container.firstElementChild as HTMLElement
    expect(badge).toBeInTheDocument()
    const color = PRIORITY_COLORS[1]
    expect(badge.style.color).toBe('rgb(239, 68, 68)') // #ef4444 in rgb
    expect(badge).toHaveStyle({ borderColor: `${color}40`, backgroundColor: `${color}1a` })
    expect(screen.getByText(/Khẩn cấp|Critical/i)).toBeInTheDocument()
  })

  it('renders fallback for unknown priority', () => {
    const { container } = render(<AlarmPriorityBadge priority={99} />)
    const badge = container.firstElementChild as HTMLElement
    expect(badge).toBeInTheDocument()
    const fallbackColor = PRIORITY_COLORS[2]
    expect(badge.style.color).toBe('rgb(249, 115, 22)') // #f97316 in rgb
    expect(badge).toHaveStyle({ borderColor: `${fallbackColor}40`, backgroundColor: `${fallbackColor}1a` })
    expect(screen.getByText('99')).toBeInTheDocument()
  })
})
