import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { StatusBadge, type StatusBadgeTone } from './status-badge'

describe('StatusBadge', () => {
  const tones: Array<{ tone: StatusBadgeTone; expectedVariantClass: string; dotClass: string }> = [
    { tone: 'ok', expectedVariantClass: 'text-success', dotClass: 'bg-success' },
    { tone: 'warn', expectedVariantClass: 'text-warning', dotClass: 'bg-warning' },
    { tone: 'bad', expectedVariantClass: 'text-destructive', dotClass: 'bg-destructive' },
    { tone: 'info', expectedVariantClass: 'text-info', dotClass: 'bg-info' },
    { tone: 'muted', expectedVariantClass: 'text-muted-foreground', dotClass: 'bg-muted-foreground' },
  ]

  tones.forEach(({ tone, expectedVariantClass, dotClass }) => {
    it(`renders correct variant and dot color for tone="${tone}"`, () => {
      const { container } = render(<StatusBadge tone={tone} label={`Status ${tone}`} />)
      const badge = container.firstElementChild as HTMLElement
      expect(badge).toHaveClass(expectedVariantClass)
      expect(screen.getByText(`Status ${tone}`)).toBeInTheDocument()

      const dot = container.querySelector('span[aria-hidden="true"]')
      expect(dot).toBeInTheDocument()
      expect(dot).toHaveClass(dotClass)
      expect(dot).not.toHaveClass('animate-pulse')
    })
  })

  it('renders pulse on the dot when pulse is true', () => {
    const { container } = render(<StatusBadge tone="warn" label="Warning" pulse />)
    const dot = container.querySelector('span[aria-hidden="true"]')
    expect(dot).toHaveClass('animate-pulse')
  })

  it('renders a custom icon instead of dot when icon prop is provided', () => {
    const { container } = render(
      <StatusBadge tone="ok" label="Ready" icon={<span data-testid="custom-icon">★</span>} />,
    )
    expect(screen.getByTestId('custom-icon')).toBeInTheDocument()
    expect(container.querySelector('.rounded-full')).toBeNull()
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
