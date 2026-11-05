import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { TableTagItem } from '../../utils/tag-table-item.utils'
import { TagListRow, type TagReading } from './TagListRow'

const tag = { id: 't1', name: 'Pump.Running', type: 'boolean', source: 'OPC UA Simulator' } as TableTagItem

function renderRow(reading?: TagReading, isLast = false) {
  renderWithProviders(
    <TagListRow tag={tag} reading={reading} isLast={isLast} picking={false} onDragStart={() => {}} actions={null} />,
  )
  return document.querySelector<HTMLElement>('[data-tag-value="t1"]')!
}

describe('TagListRow', () => {
  it('shows the name and the type in uppercase monospace', () => {
    renderRow()
    expect(screen.getByText('Pump.Running')).toBeInTheDocument()
    expect(screen.getByText('BOOL')).toHaveClass('font-mono', 'uppercase', 'text-muted-foreground')
  })

  it('colours true green, numbers in the foreground and null muted', () => {
    expect(renderRow({ value: true, quality: 'Good' })).toHaveClass('text-success')
    document.body.innerHTML = ''
    const number = renderRow({ value: 42.5, quality: 'Good' })
    expect(number).toHaveTextContent('42.5')
    expect(number).toHaveClass('text-foreground')
    document.body.innerHTML = ''
    const nil = renderRow({ value: null, quality: 'Good' })
    expect(nil).toHaveTextContent('null')
    expect(nil).toHaveClass('text-muted-foreground')
  })

  it('marks a bad reading as unavailable', () => {
    const value = renderRow({ value: 1, quality: 'Bad' })
    expect(value).toHaveTextContent('—')
    expect(value).toHaveClass('text-muted-foreground')
  })
})
