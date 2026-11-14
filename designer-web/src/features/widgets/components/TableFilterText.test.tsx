import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget } from '../types'
import { DataTableWidget } from './DataTableWidget'
import { TagTableWidget } from './DataWidgets'

function tagTable(filterText: unknown): DesignerWidget {
  return {
    id: 'tt-1',
    type: 'TAG_TABLE',
    config: {
      filterText,
      columns: [{ id: 'name', label: 'Name', kind: 'text' }],
      rows: [
        { id: 'r1', cells: { name: { text: 'Pump A' } } },
        { id: 'r2', cells: { name: { text: 'Valve' } } },
        { id: 'r3', cells: { name: { text: 'pump B' } } },
      ],
    },
  } as unknown as DesignerWidget
}

describe('table filterText', () => {
  it('TAG_TABLE shows every row without filter text', () => {
    renderWithProviders(<TagTableWidget widget={tagTable('')} />)
    expect(screen.getByText('Valve')).toBeInTheDocument()
  })

  it('TAG_TABLE keeps rows whose cell text contains the filter, ignoring case', () => {
    renderWithProviders(<TagTableWidget widget={tagTable('PUMP')} />)
    expect(screen.getByText('Pump A')).toBeInTheDocument()
    expect(screen.getByText('pump B')).toBeInTheDocument()
    expect(screen.queryByText('Valve')).toBeNull()
  })

  it('DATA_TABLE filters the loaded rows by filterText', () => {
    const widget = {
      id: 'dt-1',
      type: 'DATA_TABLE',
      config: {
        filterText: 'valve',
        dataPreview: {
          columns: [{ key: 'name', name: 'name', type: 'string' }],
          rows: [{ name: 'Pump A' }, { name: 'Valve 1' }],
        },
      },
    } as unknown as DesignerWidget
    renderWithProviders(<DataTableWidget widget={widget} projectId="p1" />)
    expect(screen.getByText('Valve 1')).toBeInTheDocument()
    expect(screen.queryByText('Pump A')).toBeNull()
  })
})
