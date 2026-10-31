import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { ProjectResolutionTable } from './ProjectResolutionTable'

describe('ProjectResolutionTable', () => {
  it('selects one preset and passes both dimensions when its row label is clicked', () => {
    const onSelect = vi.fn()
    renderWithProviders(<ProjectResolutionTable width={1920} height={1080} onSelect={onSelect} />)
    expect(screen.getByRole('radio', { name: /1920 × 1080/ })).toBeChecked()
    fireEvent.click(screen.getByText('2560 × 1440'))
    expect(onSelect).toHaveBeenCalledWith(2560, 1440)
  })

  it('clears the preset selection for custom dimensions', () => {
    const { rerender } = renderWithProviders(<ProjectResolutionTable width={1920} height={1080} onSelect={vi.fn()} />)
    rerender(<ProjectResolutionTable width={1200} height={800} onSelect={vi.fn()} />)
    expect(screen.getAllByRole('radio').every((radio) => radio.getAttribute('aria-checked') === 'false')).toBe(true)
  })
})
