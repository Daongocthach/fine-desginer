import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TagRowMenu } from './TagRowMenu'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { TableTagItem } from '../../utils/tag-table-item.utils'
import { TagListRow, type TagReading } from './TagListRow'

const tag = { id: 't1', name: 'Pump.Running', type: 'boolean', source: 'OPC UA Simulator' } as TableTagItem

function renderRow(reading?: TagReading) {
  renderWithProviders(<TagListRow tag={tag} reading={reading} picking={false} onDragStart={() => {}} actions={null} />)
  return document.querySelector<HTMLElement>('[data-tag-value="t1"]')!
}

describe('TagListRow', () => {
  it('shows the name with the value, the data type on the second line, and has tabIndex 0', () => {
    renderRow()
    expect(screen.getByText('Pump.Running')).toBeInTheDocument()
    expect(screen.getByText('Bool')).toBeInTheDocument()
    const row = document.querySelector<HTMLElement>('[data-tag-row="t1"]')!
    expect(row).toHaveAttribute('tabindex', '0')
  })

  it('marks used tags with a dot on the rail and leaves unused tags unmarked', () => {
    const { rerender } = renderWithProviders(
      <TagListRow tag={tag} used picking={false} onDragStart={() => {}} actions={null} />,
    )
    expect(document.querySelector('[data-tag-used="t1"]')).toBeInTheDocument()
    expect(screen.getByText('Đã gắn')).toHaveClass('sr-only')
    rerender(<TagListRow tag={tag} picking={false} onDragStart={() => {}} actions={null} />)
    expect(document.querySelector('[data-tag-used="t1"]')).not.toBeInTheDocument()
    expect(screen.queryByText('Đã gắn')).not.toBeInTheDocument()
  })

  it('shows actions in the tooltip and runs them without a three-dot menu', async () => {
    const user = userEvent.setup()
    const onMonitor = vi.fn()
    renderWithProviders(
      <TagListRow
        tag={tag}

        picking={false}
        onDragStart={() => {}}
        actions={null}
        tooltipActions={
          <TagRowMenu
            isVariable
            canEdit
            showUsages
            onMonitor={onMonitor}
            onWhereUsed={() => {}}
            onReplaceTag={() => {}}
            onCopySnippet={() => {}}
            onEdit={() => {}}
            onDelete={() => {}}
          />
        }
      />,
    )
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    await user.hover(document.querySelector<HTMLElement>('[data-tag-row="t1"]')!)
    const action = await screen.findByRole('button', { name: 'Báo động & lịch sử' })
    expect(screen.queryByText('OPC UA Simulator')).not.toBeInTheDocument()
    expect(action).toHaveClass('w-full', 'justify-start')
    await user.click(action)
    expect(onMonitor).toHaveBeenCalledOnce()
  })

  it('opens the replace-tag dialog from its own menu item', async () => {
    const user = userEvent.setup()
    const onWhereUsed = vi.fn()
    const onReplaceTag = vi.fn()
    renderWithProviders(
      <TagListRow
        tag={tag}

        picking={false}
        onDragStart={() => {}}
        actions={null}
        tooltipActions={
          <TagRowMenu
            isVariable={false}
            canEdit={false}
            showUsages
            onMonitor={() => {}}
            onWhereUsed={onWhereUsed}
            onReplaceTag={onReplaceTag}
            onCopySnippet={() => {}}
            onEdit={() => {}}
            onDelete={() => {}}
          />
        }
      />,
    )
    await user.hover(document.querySelector<HTMLElement>('[data-tag-row="t1"]')!)
    await user.click(await screen.findByRole('button', { name: 'Đổi biến…' }))
    expect(onReplaceTag).toHaveBeenCalledOnce()
    expect(onWhereUsed).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Nơi dùng' }))
    expect(onWhereUsed).toHaveBeenCalledOnce()
  })

  it('shows good values in a green badge and null in a neutral one', () => {
    expect(renderRow({ value: true, quality: 'Good' })).toHaveClass('text-badge-ok')
    document.body.innerHTML = ''
    const number = renderRow({ value: 42.5, quality: 'Good' })
    expect(number).toHaveTextContent('42.5')
    expect(number).toHaveClass('text-badge-ok')
    document.body.innerHTML = ''
    const nil = renderRow({ value: null, quality: 'Good' })
    expect(nil).toHaveTextContent('null')
    expect(nil).toHaveClass('text-badge-neutral')
  })

  it('shows the data type badge for internal variables', () => {
    renderWithProviders(<TagListRow tag={tag} isVariable picking={false} onDragStart={() => {}} actions={null} />)
    expect(screen.getByText('Bool')).toBeInTheDocument()
  })

  it('marks a bad reading as unavailable', () => {
    const value = renderRow({ value: 1, quality: 'Bad' })
    expect(value).toHaveTextContent('—')
    expect(value).toHaveClass('text-badge-neutral')
  })
})
