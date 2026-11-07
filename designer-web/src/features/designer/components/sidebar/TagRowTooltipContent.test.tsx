import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { TableTagItem } from '../../utils/tag-table-item.utils'
import { TagRowTooltipContent } from './TagRowTooltipContent'

const sampleTag: TableTagItem = {
  id: 't-1',
  datasourceId: 'ds-1',
  name: 'Plant.Line1.TemperatureSensor',
  type: 'float',
  source: 'OPC UA Simulator',
  address: 'ns=2;s=Line1.Temp',
  externalId: 'ext-temp-01',
  access: 'READ_ONLY',
  unit: '°C',
}

describe('TagRowTooltipContent', () => {
  it('renders tag metadata, source, address and externalId', () => {
    renderWithProviders(<TagRowTooltipContent tag={sampleTag} />)

    expect(screen.getByText('Plant.Line1.TemperatureSensor')).toBeInTheDocument()
    expect(screen.getByText('FLOAT · READ_ONLY · °C')).toBeInTheDocument()
    expect(screen.getByText('OPC UA Simulator')).toBeInTheDocument()
    expect(screen.getByText('ns=2;s=Line1.Temp')).toBeInTheDocument()
    expect(screen.getByText('ext-temp-01')).toBeInTheDocument()
  })

  it('renders full value without truncation when string is longer than 200 characters', () => {
    const longString = 'x'.repeat(260)
    renderWithProviders(
      <TagRowTooltipContent
        tag={sampleTag}
        reading={{
          value: longString,
          quality: 'Good',
        }}
      />,
    )

    const valueEl = screen.getByTestId('tag-tooltip-value')
    expect(valueEl).toBeInTheDocument()
    expect(valueEl.textContent).toContain(longString)
    expect(valueEl.textContent?.length).toBeGreaterThanOrEqual(260)
    expect(valueEl.textContent).not.toContain('…')
  })

  it('shows quality badge with correct style for Good and Bad quality', () => {
    const { rerender } = renderWithProviders(
      <TagRowTooltipContent
        tag={sampleTag}
        reading={{
          value: 42,
          quality: 'Good',
        }}
      />,
    )

    expect(screen.getByText('Good')).toBeInTheDocument()

    rerender(
      <TagRowTooltipContent
        tag={sampleTag}
        reading={{
          value: 0,
          quality: 'Bad',
        }}
      />,
    )

    expect(screen.getByText('Bad')).toBeInTheDocument()
  })

  it('shows unavailable message when reading is missing or has Bad quality', () => {
    const { rerender } = renderWithProviders(<TagRowTooltipContent tag={sampleTag} />)
    expect(screen.getByText(/not available|chưa đọc được|无法读取/i)).toBeInTheDocument()

    rerender(
      <TagRowTooltipContent
        tag={sampleTag}
        reading={{
          value: 123,
          quality: 'Bad',
        }}
      />,
    )
    expect(screen.getByText(/not available|chưa đọc được|无法读取/i)).toBeInTheDocument()
  })
})
