import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { StatusBadge, type StatusBadgeTone } from './status-badge'

describe('StatusBadge', () => {
  const tones: Array<{ tone: StatusBadgeTone; expectedVariantClass: string }> = [
    { tone: 'ok', expectedVariantClass: 'text-badge-ok' },
    { tone: 'warn', expectedVariantClass: 'text-warning' },
    { tone: 'bad', expectedVariantClass: 'text-destructive' },
    { tone: 'info', expectedVariantClass: 'text-info' },
    { tone: 'paused', expectedVariantClass: 'text-badge-violet' },
    { tone: 'muted', expectedVariantClass: 'text-badge-neutral' },
  ]

  tones.forEach(({ tone, expectedVariantClass }) => {
    it(`renders a borderless soft badge without a dot for tone="${tone}"`, () => {
      const { container } = render(<StatusBadge tone={tone} label={`Status ${tone}`} />)
      const badge = container.firstElementChild as HTMLElement
      expect(badge).toHaveClass(expectedVariantClass, 'rounded-md', 'border-transparent')
      expect(screen.getByText(`Status ${tone}`)).toBeInTheDocument()
      expect(container.querySelector('span[aria-hidden="true"]')).toBeNull()
    })
  })

  it('renders a custom icon instead of dot when icon prop is provided', () => {
    const { container } = render(
      <StatusBadge tone="ok" label="Ready" icon={<span data-testid="custom-icon">★</span>} />,
    )
    expect(screen.getByTestId('custom-icon')).toBeInTheDocument()
    expect(container.querySelector('span[aria-hidden="true"]')).toBeNull()
  })

  it('renders a spinner when loading is true even if icon is provided', () => {
    const { container } = render(
      <StatusBadge tone="info" label="Loading" loading icon={<span data-testid="custom-icon">★</span>} />,
    )
    expect(screen.queryByTestId('custom-icon')).toBeNull()
    const spinner = container.querySelector('[data-slot="spinner"]')
    expect(spinner).toBeInTheDocument()
    expect(spinner).toHaveClass('animate-spin')
  })

  it('applies labelClassName and custom className', () => {
    const { container } = render(
      <StatusBadge tone="ok" label="Custom" className="my-badge" labelClassName="hidden sm:inline" />,
    )
    const badge = container.firstElementChild as HTMLElement
    expect(badge).toHaveClass('my-badge')
    const labelSpan = screen.getByText('Custom')
    expect(labelSpan).toHaveClass('truncate')
    expect(labelSpan).toHaveClass('hidden')
    expect(labelSpan).toHaveClass('sm:inline')
  })
})
