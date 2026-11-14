import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { SAMPLE_SCADA_FACTORIES } from '../constants/scada-monitor.constants'
import { ScadaMonitorSidebar } from './ScadaMonitorSidebar'

describe('ScadaMonitorSidebar', () => {
  it('lists every factory with its screens and marks the selected screen', () => {
    renderWithProviders(<ScadaMonitorSidebar factories={SAMPLE_SCADA_FACTORIES} selectedScreenId="x1-furnace-w1" />)

    expect(screen.getByText('Factory SCADA')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mở hoặc thu gọn X1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mở hoặc thu gọn X5' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'SCADA FURNACE W1' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getAllByRole('button', { name: 'SCADA CNC' })[0]).not.toHaveAttribute('aria-current')
  })

  it('reports the clicked screen and the navigation actions', () => {
    const onSelectScreen = vi.fn()
    const onDashboard = vi.fn()
    const onSystemSettings = vi.fn()
    renderWithProviders(
      <ScadaMonitorSidebar
        factories={SAMPLE_SCADA_FACTORIES}
        onSelectScreen={onSelectScreen}
        onDashboard={onDashboard}
        onSystemSettings={onSystemSettings}
      />,
    )

    fireEvent.click(screen.getAllByRole('button', { name: 'SCADA CASTING' })[0])
    expect(onSelectScreen).toHaveBeenCalledWith({ id: 'x1-casting', name: 'SCADA CASTING' })

    fireEvent.click(screen.getByRole('button', { name: 'Tổng quan' }))
    expect(onDashboard).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt hệ thống' }))
    expect(onSystemSettings).toHaveBeenCalledTimes(1)
  })

  it('collapses and re-expands a factory group', () => {
    renderWithProviders(<ScadaMonitorSidebar factories={SAMPLE_SCADA_FACTORIES} />)

    const x2 = screen.getByRole('button', { name: 'Mở hoặc thu gọn X2' })
    expect(x2).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getAllByRole('button', { name: 'SCADA CNC' })).toHaveLength(4)

    fireEvent.click(x2)
    expect(x2).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getAllByRole('button', { name: 'SCADA CNC' })).toHaveLength(3)

    fireEvent.click(x2)
    expect(x2).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getAllByRole('button', { name: 'SCADA CNC' })).toHaveLength(4)
  })
})
