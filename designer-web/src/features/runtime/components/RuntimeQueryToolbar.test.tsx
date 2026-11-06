import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { RuntimeQueryToolbar } from './RuntimeQueryToolbar'

describe('RuntimeQueryToolbar', () => {
  it('runs queries and disables execution while pending', () => {
    const onRun = vi.fn()
    const props = {
      running: false,
      maxRows: 100,
      history: [],
      onRun,
      onMaxRowsChange: vi.fn(),
      onSelectHistory: vi.fn(),
      onClearHistory: vi.fn(),
    }
    const { rerender } = renderWithProviders(<RuntimeQueryToolbar {...props} />)
    fireEvent.click(screen.getByRole('button', { name: /Chạy/ }))
    expect(onRun).toHaveBeenCalledOnce()
    expect(screen.getByRole('combobox')).toHaveTextContent('100')
    rerender(<RuntimeQueryToolbar {...props} running />)
    expect(screen.getByRole('button', { name: /Chạy/ })).toBeDisabled()
  })
})
