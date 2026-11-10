import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { RuntimeQueryToolbar } from './RuntimeQueryToolbar'

describe('RuntimeQueryToolbar', () => {
  it('shows the row limit inside the settings popover', () => {
    const onMaxRowsChange = vi.fn()
    renderWithProviders(
      <RuntimeQueryToolbar
        maxRows={100}
        history={[]}
        onMaxRowsChange={onMaxRowsChange}
        onSelectHistory={vi.fn()}
        onClearHistory={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }))
    expect(screen.getByRole('combobox')).toHaveTextContent('100')
  })
})
