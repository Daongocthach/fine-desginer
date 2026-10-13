import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { RuntimeLiveStatus } from './RuntimeLiveStatus'

const reading = (quality: string) => ({ value: 1, quality, timestamp: 't', datasourceId: 'd' })

describe('RuntimeLiveStatus', () => {
  it('still reports staleness when its badge is hidden', () => {
    const onStaleChange = vi.fn()
    renderWithProviders(
      <RuntimeLiveStatus
        showBadge={false}
        values={{ t1: reading('Good') }}
        error={null}
        partialErrors={[]}
        fetching={false}
        updatedAt={Date.now() - 60000}
        onStaleChange={onStaleChange}
      />,
    )
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(onStaleChange).toHaveBeenCalledWith(true)
  })

  it('reports an interrupted connection', () => {
    renderWithProviders(
      <RuntimeLiveStatus
        values={{}}
        error={new Error('down')}
        partialErrors={[]}
        fetching={false}
        updatedAt={Date.now()}
      />,
    )
    expect(screen.getByRole('status')).toHaveTextContent('Dữ liệu gián đoạn')
  })

  it('reports bad quality readings', () => {
    renderWithProviders(
      <RuntimeLiveStatus
        values={{ t1: reading('Bad') }}
        error={null}
        partialErrors={[]}
        fetching={false}
        updatedAt={Date.now()}
      />,
    )
    expect(screen.getByRole('status')).toHaveTextContent('Quality không tốt')
  })

  it('reports live data in the top-left corner', () => {
    renderWithProviders(
      <RuntimeLiveStatus
        values={{ t1: reading('Good') }}
        error={null}
        partialErrors={[]}
        fetching={false}
        updatedAt={Date.now()}
      />,
    )
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Dữ liệu live')
    expect(status.parentElement).toHaveClass('fixed', 'left-2', 'top-2')
  })
})
