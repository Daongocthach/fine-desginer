import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { CountBadge } from './count-badge'

describe('CountBadge', () => {
  it('renders value with default muted tone and tabular-nums class', () => {
    const { container } = render(<CountBadge value={42} />)
    const badge = container.firstElementChild as HTMLElement
    expect(badge).toHaveClass('tabular-nums', 'text-2xs', 'font-normal')
    expect(badge.tagName).toBe('SPAN')
    expect(badge).toHaveClass('text-muted-foreground')
    expect(screen.getByText('(42)')).toBeInTheDocument()
    expect(badge).not.toHaveAttribute('aria-hidden')
    expect(container.querySelector('.sr-only')).toBeNull()
  })

  it('renders value with tone="primary"', () => {
    const { container } = render(<CountBadge value={5} tone="primary" />)
    const badge = container.firstElementChild as HTMLElement
    expect(badge).toHaveClass('tabular-nums')
    expect(badge).toHaveClass('text-muted-foreground', 'text-2xs')
    expect(screen.getByText('(5)')).toBeInTheDocument()
  })

  it('wraps badge in tooltip and sr-only label when label is given', () => {
    const { container } = render(<CountBadge value={3} label="3 active items" />)
    const badge = screen.getByText('(3)')
    expect(badge).toHaveAttribute('aria-hidden', 'true')

    const srOnly = container.querySelector('.sr-only')
    expect(srOnly).toBeInTheDocument()
    expect(srOnly).toHaveTextContent('3 active items')
  })

  it('applies custom className', () => {
    const { container } = render(<CountBadge value="12/20" className="font-mono custom-class" />)
    const badge = container.firstElementChild as HTMLElement
    expect(badge).toHaveClass('tabular-nums')
    expect(badge).toHaveClass('font-mono')
    expect(badge).toHaveClass('custom-class')
    expect(screen.getByText('(12/20)')).toBeInTheDocument()
  })
})
